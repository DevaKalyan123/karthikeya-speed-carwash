from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from sqlalchemy.exc import IntegrityError
from app.extensions import db
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.service_request import ServiceRequest
from app.routes.admin_routes import admin_required
from app.utils.booking_access import booking_actor, owned_requests

from app.routes.razorpay_routes import razorpay_bp, test_checkout_enabled

payment_bp = Blueprint("payment", __name__)
payment_bp.register_blueprint(razorpay_bp, url_prefix="/razorpay")


def error(message, status=400):
    return jsonify({"success": False, "message": message}), status


@payment_bp.route("/<int:invoice_id>/select-method", methods=["POST"])
@jwt_required()
def select_payment_method(invoice_id):
    actor = booking_actor()
    if not actor or actor.role != "customer":
        return error("Customer access only", 403)
    request_ids = owned_requests(actor).with_entities(ServiceRequest.id)
    invoice = Invoice.query.filter(Invoice.id == invoice_id, Invoice.request_id.in_(request_ids), Invoice.deleted_at.is_(None)).with_for_update().first()
    if not invoice:
        return error("Invoice not found", 404)
    if invoice.request.status == "Cancelled" or invoice.payment_status != "Unpaid":
        return error("Payment selection is not available", 409)
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get("payment_method") not in ("Cash", "UPI"):
        return error("Select Cash or PP")
    try:
        raw_tip = data.get("tip_amount", "0.00")
        if raw_tip is None or raw_tip == "":
            raw_tip = "0.00"
        tip = Decimal(str(raw_tip))
        limit = Decimal("9999999999.99")
        if not tip.is_finite() or tip < 0 or tip > limit or tip != tip.quantize(Decimal("0.01")):
            raise ValueError()
        service_amount = invoice.service_amount
        total = service_amount + tip
        if total > limit:
            raise ValueError()
    except (ValueError, InvalidOperation, TypeError):
        return error("Enter a valid optional tip (non-negative, up to two decimal places, within total limit)")
    try:
        online = data["payment_method"] == "UPI" and test_checkout_enabled()
        if online and total <= sum(p.amount for p in invoice.payments):
            return error("No outstanding amount", 409)
        invoice.tip_amount = tip
        invoice.total_amount = total
        invoice.requested_payment_method = "Razorpay" if online else data["payment_method"]
        invoice.payment_status = "Awaiting Confirmation"
        invoice.payment_requested_at = datetime.now(timezone.utc)
        db.session.commit()
        return jsonify({"success": True, "message": "Ready for online payment" if online else "Payment request sent to admin",
                        "next_action": "razorpay_checkout" if online else None, "invoice_id": invoice.id,
                        "invoice_number": invoice.invoice_number, "subtotal": str(invoice.effective_subtotal),
                        "discount_amount": str(invoice.discount_amount), "service_amount": str(invoice.service_amount),
                        "tip_amount": str(invoice.tip_amount), "total_amount": str(invoice.total_amount),
                        "requested_payment_method": invoice.requested_payment_method, "payment_status": invoice.payment_status}), 200
    except IntegrityError:
        db.session.rollback()
        return error("Unable to submit payment request", 409)


@payment_bp.route("/admin/pending", methods=["GET"])
@admin_required
def get_pending_payments():
    invoices = Invoice.query.filter_by(payment_status="Awaiting Confirmation", deleted_at=None).order_by(Invoice.payment_requested_at.desc()).all()
    result = []
    for invoice in invoices:
        req = invoice.request
        paid = sum((p.amount for p in invoice.payments), Decimal("0.00"))
        result.append({"invoice_id": invoice.id, "invoice_number": invoice.invoice_number, "request_id": req.id,
                       "customer_name": req.contact_name, "mobile": req.contact_mobile, "car_name": req.car_make,
                       "car_number": req.vehicle.car_number, "booking_source": req.booking_source,
                       "subtotal": str(invoice.effective_subtotal), "discount_amount": str(invoice.discount_amount),
                       "service_amount": str(invoice.service_amount), "tip_amount": str(invoice.tip_amount),
                       "total_amount": str(invoice.total_amount), "balance_amount": str(invoice.total_amount - paid),
                       "requested_payment_method": invoice.requested_payment_method, "payment_status": invoice.payment_status,
                       "payment_requested_at": invoice.payment_requested_at.isoformat() if invoice.payment_requested_at else None})
    return jsonify({"success": True, "total": len(result), "data": result}), 200


@payment_bp.route("/<int:invoice_id>/pay", methods=["POST"])
@admin_required
def record_payment(invoice_id):
    invoice = Invoice.query.filter_by(id=invoice_id, deleted_at=None).with_for_update().first()
    if not invoice:
        return error("Invoice not found", 404)
    if invoice.razorpay_order_id and invoice.payment_status == "Awaiting Confirmation":
        return error("Razorpay checkout is open. Reconcile it before taking a manual payment.", 409)
    if invoice.payment_status == "Paid":
        return error("Invoice already paid", 409)
    if invoice.payment_status not in ("Unpaid", "Awaiting Confirmation") or invoice.request.status == "Cancelled":
        return error("Payment cannot be recorded for this invoice", 409)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Invalid request body")
    if invoice.requested_payment_method == "Razorpay" and invoice.payment_status == "Awaiting Confirmation":
        return error("Complete this payment through Razorpay checkout", 409)
    # Admin may record an actual received payment even without a customer request.
    if invoice.payment_status == "Awaiting Confirmation":
        method = invoice.requested_payment_method
        if method not in ("Cash", "UPI") or data.get("payment_method", method) != method:
            return error("Payment method does not match customer selection")
    else:
        method = data.get("payment_method")
        if method not in ("Cash", "UPI"):
            return error("Select Cash or PP")
    paid = sum((p.amount for p in invoice.payments), Decimal("0.00"))
    # The input is the final actual tip, not an additional tip on top of the customer's proposal.
    try:
        raw_tip = data.get("tip_amount", invoice.tip_amount or Decimal("0.00"))
        tip = Decimal(str(raw_tip if raw_tip not in (None, "") else "0.00"))
        limit = Decimal("9999999999.99")
        if not tip.is_finite() or tip < 0 or tip > limit or tip != tip.quantize(Decimal("0.01")):
            raise ValueError()
        if paid and tip != (invoice.tip_amount or Decimal("0.00")):
            return error("Cannot change tips after a payment has been recorded", 409)
        total = invoice.service_amount + tip
        if total > limit:
            raise ValueError()
    except (ValueError, InvalidOperation, TypeError):
        return error("Enter a valid optional tip with up to two decimal places")
    balance = total - paid
    if balance <= 0:
        return error("No outstanding balance", 409)
    try:
        amount = Decimal(str(data.get("amount")))
        if not amount.is_finite() or amount <= 0 or amount > Decimal("9999999999.99") or amount != amount.quantize(Decimal("0.01")):
            raise ValueError()
    except (ValueError, InvalidOperation, TypeError):
        return error("Enter a valid received amount")
    if amount != balance:
        return error(f"Received amount must be {balance:.2f}")
    cash_amount = None
    if "cash_amount" in data:
        try:
            cash_amount = Decimal(str(data["cash_amount"]))
            if (not cash_amount.is_finite() or not 0 < cash_amount < amount
                    or cash_amount != cash_amount.quantize(Decimal("0.01"))):
                raise ValueError()
        except (InvalidOperation, ValueError, TypeError):
            return error("Enter positive Cash and PhonePe amounts with up to two decimal places")
        method = "UPI"

    transaction_id = data.get("transaction_id")
    if method == "UPI" and transaction_id not in (None, ""):
        if not isinstance(transaction_id, str) or len(transaction_id.strip()) > 100:
            return error("Invalid transaction reference")
        transaction_id = transaction_id.strip()
        transaction_id = transaction_id or None
        if transaction_id and Payment.query.filter_by(transaction_id=transaction_id).first():
            return error("Transaction ID already exists", 409)
    else:
        transaction_id = None
    try:
        if cash_amount is not None:
            db.session.add(Payment(invoice_id=invoice.id, amount=cash_amount, payment_method="Cash"))
        payment = Payment(
            invoice_id=invoice.id,
            amount=amount if cash_amount is None else amount - cash_amount,
            payment_method=method,
            transaction_id=transaction_id,
        )
        db.session.add(payment)
        invoice.tip_amount = tip
        invoice.total_amount = total
        invoice.payment_status = "Paid"
        db.session.commit()
        return jsonify({"success": True, "message": "Payment confirmed and bill closed successfully", "invoice_id": invoice.id,
                        "invoice_number": invoice.invoice_number, "subtotal": str(invoice.effective_subtotal),
                        "discount_amount": str(invoice.discount_amount), "service_amount": str(invoice.service_amount),
                        "tip_amount": str(invoice.tip_amount), "total_amount": str(invoice.total_amount),
                        "paid_amount": str(amount), "payment_method": "Cash + PhonePe" if cash_amount is not None else payment.payment_method,
                        "payment_status": invoice.payment_status, "transaction_id": payment.transaction_id}), 201
    except IntegrityError:
        db.session.rollback()
        return error("Payment could not be recorded", 409)


@payment_bp.route("/<int:invoice_id>/reject", methods=["POST"])
@admin_required
def reject_payment(invoice_id):
    invoice = Invoice.query.filter_by(id=invoice_id, deleted_at=None).with_for_update().first()
    if not invoice:
        return error("Invoice not found", 404)
    if invoice.razorpay_order_id and invoice.payment_status == "Awaiting Confirmation":
        return error("Razorpay checkout is open. Reconcile it before taking a manual payment.", 409)
    if invoice.payment_status != "Awaiting Confirmation":
        return error("No pending payment request", 409)
    # Remove only an unconfirmed tip; never alter a recorded payment.
    service_amount = invoice.service_amount
    paid = sum((p.amount for p in invoice.payments), Decimal("0.00"))
    if paid > service_amount:
        return error("Recorded payments exceed the service amount; reconcile the invoice before rejecting", 409)
    try:
        invoice.total_amount = service_amount
        invoice.tip_amount = Decimal("0.00")
        invoice.payment_status = "Unpaid"
        invoice.requested_payment_method = None
        invoice.payment_requested_at = None
        db.session.commit()
        return jsonify({"success": True, "message": "Payment request rejected. Customer can select again.", "payment_status": invoice.payment_status, "service_amount": str(invoice.service_amount), "tip_amount": str(invoice.tip_amount), "total_amount": str(invoice.total_amount)}), 200
    except IntegrityError:
        db.session.rollback()
        return error("Unable to reject payment request", 409)
