import os
import re
from datetime import datetime, timezone
from decimal import Decimal

import razorpay
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required
from razorpay.errors import SignatureVerificationError
from requests.exceptions import RequestException
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.service_request import ServiceRequest
from app.utils.booking_access import booking_actor, owned_requests


razorpay_bp = Blueprint("razorpay_checkout", __name__)
METHOD = "Razorpay"
PENDING = "Awaiting Confirmation"
CURRENCY = "INR"
GATEWAY_ERRORS = (razorpay.errors.BadRequestError, razorpay.errors.ServerError,
                  razorpay.errors.GatewayError, RequestException)


def test_checkout_enabled():
    return (
        os.getenv("RAZORPAY_TEST_CHECKOUT_ENABLED") == "true"
        and os.getenv("RAZORPAY_KEY_ID", "").startswith("rzp_test_")
        and bool(os.getenv("RAZORPAY_KEY_SECRET"))
    )


def gateway_client():
    return razorpay.Client(auth=(
        os.environ["RAZORPAY_KEY_ID"], os.environ["RAZORPAY_KEY_SECRET"]
    ))


def error(message, status):
    return jsonify(success=False, message=message), status


def owned_invoice_query(invoice_id):
    actor = booking_actor()
    if not actor or actor.role != "customer":
        return None
    request_ids = owned_requests(actor).with_entities(ServiceRequest.id)
    return Invoice.query.filter(
        Invoice.id == invoice_id, Invoice.request_id.in_(request_ids)
    )


def amount_due(invoice):
    collected = sum((payment.amount for payment in invoice.payments), Decimal("0.00"))
    return invoice.total_amount - collected


def unavailable(invoice):
    return invoice.deleted_at is not None or invoice.request.status == "Cancelled"


def reconcile_payment(invoice, payment):
    payment_id = payment.get("id")
    if not isinstance(payment_id, str) or not re.fullmatch(r"pay_[A-Za-z0-9]+", payment_id):
        return error("Invalid Razorpay payment ID", 400)
    if (
        not invoice.razorpay_order_id
        or invoice.razorpay_amount_paise is None
        or payment.get("order_id") != invoice.razorpay_order_id
        or payment.get("currency") != CURRENCY
        or payment.get("amount") != invoice.razorpay_amount_paise
    ):
        return error("Payment does not match this invoice", 409)
    if payment.get("status") != "captured" or payment.get("amount_refunded", 0) != 0:
        return error("Payment is awaiting capture or has been refunded", 409)
    existing = Payment.query.filter_by(transaction_id=payment_id).first()
    if existing and existing.invoice_id == invoice.id and existing.payment_method == METHOD:
        return jsonify(success=True, payment_status="Paid")
    if existing or unavailable(invoice) or invoice.payment_status != PENDING or invoice.requested_payment_method != METHOD:
        return error("Payment requires administrator reconciliation", 409)
    amount = Decimal(invoice.razorpay_amount_paise) / 100
    if amount <= 0 or amount != amount_due(invoice):
        return error("Invoice balance changed. Payment requires reconciliation.", 409)

    try:
        db.session.add(Payment(
            invoice_id=invoice.id, amount=amount,
            payment_method=METHOD, transaction_id=payment_id,
        ))
        invoice.payment_status = "Paid"
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error("Unable to record payment. Refresh and try again.", 409)
    return jsonify(success=True, payment_status="Paid")


@razorpay_bp.post("/<int:invoice_id>/order")
@jwt_required()
def create_checkout_order(invoice_id):
    if not test_checkout_enabled():
        return error("Online test checkout is disabled", 503)
    query = owned_invoice_query(invoice_id)
    if query is None:
        return error("Customer access only", 403)
    invoice = query.with_for_update().first()
    if not invoice or unavailable(invoice):
        return error("Invoice not found", 404)
    if invoice.payment_status == "Paid":
        return jsonify(success=True, payment_status="Paid")

    if invoice.payment_status != PENDING or invoice.requested_payment_method != METHOD:
        return error("Select PhonePe / UPI in My Requests before starting checkout", 409)

    balance = amount_due(invoice)
    if balance <= 0:
        return error("No outstanding amount", 409)
    amount_paise = int(balance * 100)

    if invoice.razorpay_order_id:
        if (invoice.payment_status != PENDING or invoice.requested_payment_method != METHOD
                or invoice.razorpay_amount_paise != amount_paise):
            return error("Online payment requires administrator reconciliation", 409)
        # Recover a captured payment even if Checkout or the webhook was interrupted.
        try:
            payments = gateway_client().order.payments(invoice.razorpay_order_id).get("items", [])
        except GATEWAY_ERRORS:
            current_app.logger.warning("Razorpay order status check failed for invoice %s", invoice_id)
            return error("Unable to check online payment. Try again.", 502)
        for payment in payments:
            if payment.get("status") == "captured":
                return reconcile_payment(invoice, payment)
        if any(payment.get("status") == "authorized" for payment in payments):
            return error("Payment is awaiting capture. Check again shortly.", 409)
    else:
        try:
            order = gateway_client().order.create({
                "amount": amount_paise,
                "currency": CURRENCY,
                "receipt": f"carwash-{invoice.id}",
            })
        except GATEWAY_ERRORS:
            current_app.logger.warning("Razorpay order creation failed for invoice %s", invoice_id)
            return error("Unable to start online checkout. Try again.", 502)
        invoice.razorpay_order_id = order["id"]
        invoice.razorpay_amount_paise = amount_paise
        invoice.requested_payment_method = METHOD
        invoice.payment_status = PENDING
        invoice.payment_requested_at = datetime.now(timezone.utc)
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            return error("Unable to save checkout order", 409)

    return jsonify(
        success=True, key_id=os.environ["RAZORPAY_KEY_ID"],
        order_id=invoice.razorpay_order_id, amount=amount_paise, currency=CURRENCY,
    )


@razorpay_bp.post("/<int:invoice_id>/verify")
@jwt_required()
def verify_checkout(invoice_id):
    if not test_checkout_enabled():
        return error("Online test checkout is disabled", 503)
    query = owned_invoice_query(invoice_id)
    if query is None:
        return error("Customer access only", 403)
    invoice = query.first()
    if not invoice or unavailable(invoice) or not invoice.razorpay_order_id:
        return error("Checkout order not found", 404)

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Invalid payment details", 400)
    payment_id = data.get("razorpay_payment_id")
    signature = data.get("razorpay_signature")
    if (
        data.get("razorpay_order_id") != invoice.razorpay_order_id
        or not isinstance(payment_id, str) or not re.fullmatch(r"pay_[A-Za-z0-9]{1,90}", payment_id)
        or not isinstance(signature, str) or not re.fullmatch(r"[a-f0-9]{64}", signature)
    ):
        return error("Invalid payment details", 400)

    client = gateway_client()
    try:
        client.utility.verify_payment_signature({
            "razorpay_order_id": invoice.razorpay_order_id,
            "razorpay_payment_id": payment_id,
            "razorpay_signature": signature,
        })
        payment = client.payment.fetch(payment_id)
    except SignatureVerificationError:
        return error("Payment signature verification failed", 400)
    except GATEWAY_ERRORS:
        current_app.logger.warning("Razorpay payment verification failed for invoice %s", invoice_id)
        return error("Unable to verify payment right now. Try again.", 502)

    # Refresh values loaded before the network request while acquiring the row lock.
    invoice = query.populate_existing().with_for_update().first()
    if not invoice or unavailable(invoice):
        return error("Invoice unavailable for reconciliation", 409)
    return reconcile_payment(invoice, payment)


@razorpay_bp.post("/webhook")
def receive_webhook():
    secret = os.getenv("RAZORPAY_WEBHOOK_SECRET")
    if not test_checkout_enabled() or not secret:
        return error("Webhook is disabled", 503)
    signature = request.headers.get("X-Razorpay-Signature", "")
    if not re.fullmatch(r"[a-f0-9]{64}", signature):
        return error("Invalid webhook signature", 400)
    try:
        payload = request.get_data(cache=True).decode("utf-8")
        gateway_client().utility.verify_webhook_signature(payload, signature, secret)
    except (SignatureVerificationError, UnicodeDecodeError):
        return error("Invalid webhook signature", 400)
    event = request.get_json(silent=True)
    if not isinstance(event, dict):
        return error("Invalid webhook body", 400)
    if event.get("event") != "payment.captured":
        return "", 204

    payment = event.get("payload", {}).get("payment", {}).get("entity", {})
    order_id = payment.get("order_id")
    if not isinstance(order_id, str) or not order_id:
        return "", 204
    invoice = Invoice.query.filter_by(razorpay_order_id=order_id).with_for_update().first()
    if not invoice:
        return "", 204
    return reconcile_payment(invoice, payment)
