from flask import Blueprint, jsonify, request, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy.dialects.postgresql import insert
from app.extensions import db
from app.routes.razorpay_routes import test_checkout_enabled
from app.models.user import User
from app.models.invoice import Invoice
from app.models.customer import Customer
from app.models.service_request import ServiceRequest
from app.models.staff_invoice_share import StaffInvoiceShare
from app.routes.admin_routes import admin_required
from app.utils.invoice_pdf import generate_invoice_pdf
from app.utils.booking_access import booking_actor, can_access_booking

invoice_bp = Blueprint("invoice", __name__)


@invoice_bp.route("/forwarded", methods=["DELETE"])
@invoice_bp.route("/forwarded/<int:invoice_id>", methods=["DELETE"])
@jwt_required()
def delete_forwarded_bills(invoice_id=None):
    actor = booking_actor()
    if not actor or actor.role != "management":
        return jsonify({"success": False, "message": "Active staff access only"}), 403

    shares = StaffInvoiceShare.query.filter_by(staff_user_id=actor.id)
    if invoice_id is not None:
        shares = shares.filter_by(invoice_id=invoice_id)
    deleted_count = shares.delete(synchronize_session=False)
    db.session.commit()
    return jsonify({"success": True, "deleted_count": deleted_count}), 200


@invoice_bp.route("/<int:invoice_id>/forward-to-staff", methods=["POST"])
@admin_required
def forward_invoice(invoice_id):
    data = request.get_json(silent=True)
    staff_id = data.get("staff_user_id") if isinstance(data, dict) else None
    if type(staff_id) is not int or staff_id <= 0:
        return jsonify({"success": False, "message": "Select a staff member"}), 400
    invoice = db.session.get(Invoice, invoice_id)
    if not invoice or invoice.deleted_at is not None:
        return jsonify({"success": False, "message": "Invoice not found"}), 404
    if invoice.payment_status != "Paid" or invoice.request.status == "Cancelled":
        return jsonify({"success": False, "message": "Only completed bills can be forwarded"}), 409
    staff = db.session.get(User, staff_id)
    if not staff or staff.role != "management" or not staff.is_active:
        return jsonify({"success": False, "message": "Select an active staff member"}), 400
    statement = insert(StaffInvoiceShare).values(
        invoice_id=invoice_id,
        staff_user_id=staff_id,
        shared_by_user_id=int(get_jwt_identity()),
    ).on_conflict_do_nothing(index_elements=["invoice_id", "staff_user_id"])
    db.session.execute(statement)
    db.session.commit()
    return jsonify({"success": True, "message": "Bill is available to the selected staff member"}), 200


@invoice_bp.route("/my-invoices", methods=["GET"])
@jwt_required()
def my_invoices():
    actor = booking_actor()
    if not actor:
        return jsonify({"success": False, "message": "Customer or active management access only"}), 403
    query = Invoice.query.join(ServiceRequest).filter(ServiceRequest.status != "Cancelled", Invoice.deleted_at.is_(None))
    if actor.role == "management":
        query = query.filter(Invoice.payment_status == "Paid")
        forwarded = query.join(
            StaffInvoiceShare, StaffInvoiceShare.invoice_id == Invoice.id
        ).filter(StaffInvoiceShare.staff_user_id == actor.id).order_by(
            StaffInvoiceShare.shared_at.desc(), Invoice.id.desc()
        ).all()
        result = [
            {
                "invoice_id": invoice.id,
                "invoice_number": invoice.invoice_number,
                "customer_name": invoice.request.contact_name,
                "car_number": invoice.request.vehicle.car_number,
                "payment_status": invoice.payment_status,
            }
            for invoice in forwarded
        ]
        return jsonify({"success": True, "total": len(result), "data": result}), 200
    else:
        customer = Customer.query.filter_by(user_id=actor.id).first()
        if not customer:
            return jsonify({"success": False, "message": "Customer not found"}), 404
        query = query.filter(ServiceRequest.customer_id == customer.id)
        if test_checkout_enabled():
            query = query.filter(
                (Invoice.payment_status == "Paid")
                | ((Invoice.payment_status == "Awaiting Confirmation")
                   & (Invoice.requested_payment_method == "Razorpay"))
            )
        else:
            query = query.filter(Invoice.payment_status == "Paid")
    invoices = query.order_by(Invoice.id.desc()).all()
    result = []
    for invoice in invoices:
        req = invoice.request
        payment = max(invoice.payments, key=lambda item: item.id, default=None)
        result.append({
            "invoice_id": invoice.id, "invoice_number": invoice.invoice_number, "request_id": invoice.request_id,
            "customer_name": req.contact_name, "mobile": req.contact_mobile, "village": req.customer.village,
            "car_make": req.car_make, "car_name": req.car_make, "car_number": req.vehicle.car_number,
            "booking_source": req.booking_source,
            "appointment_date": req.appointment_date.isoformat() if req.appointment_date else None,
            "appointment_time": req.confirmed_start_time.strftime("%H:%M") if req.confirmed_start_time else None,
            "appointment_status": req.appointment_status or "Not Scheduled",
            "subtotal": str(invoice.effective_subtotal), "discount_amount": str(invoice.discount_amount),
            "service_amount": str(invoice.service_amount), "tip_amount": str(invoice.tip_amount),
            "total_amount": str(invoice.total_amount), "payment_status": invoice.payment_status,
            "payment_method": payment.payment_method if payment else ("No Payment Required" if invoice.total_amount == 0 else None),
            "online_payment_available": test_checkout_enabled() and (
                invoice.payment_status == "Awaiting Confirmation"
                and invoice.requested_payment_method == "Razorpay"
                and invoice.total_amount > sum(item.amount for item in invoice.payments)
            ),
            "online_payment_started": invoice.payment_status == "Awaiting Confirmation"
                and invoice.requested_payment_method == "Razorpay"
                and bool(invoice.razorpay_order_id),
            "transaction_id": payment.transaction_id if payment else None,
            "paid_at": payment.paid_at.isoformat() if payment and payment.paid_at else None,
            "created_at": invoice.created_at.isoformat(),
            "services": [{"service_id": item.service_id, "service_name": item.service.service_name,
                          "amount": str(item.amount) if item.amount is not None else None} for item in req.items]
        })
    return jsonify({"success": True, "total": len(result), "data": result}), 200


@invoice_bp.route("/<int:invoice_id>/download", methods=["GET"])
@jwt_required()
def download_invoice(invoice_id):
    user = db.session.get(User, int(get_jwt_identity()))
    if not user or not user.is_active:
        return jsonify({"success": False, "message": "Access denied"}), 403
    invoice = db.session.get(Invoice, invoice_id)
    if not invoice or invoice.deleted_at is not None:
        return jsonify({"success": False, "message": "Invoice not found"}), 404
    if user.role != "admin":
        actor = booking_actor()
        if not actor:
            return jsonify({"success": False, "message": "Access denied"}), 403
        if actor.role == "management":
            if db.session.get(StaffInvoiceShare, (invoice_id, actor.id)) is None:
                return jsonify({"success": False, "message": "Invoice not found"}), 404
        elif not can_access_booking(actor, invoice.request):
            return jsonify({"success": False, "message": "Access denied"}), 403
        if invoice.payment_status != "Paid":
            return jsonify({"success": False, "message": "Complete payment to download invoice"}), 409
    if invoice.request.status == "Cancelled":
        return jsonify({"success": False, "message": "Request has been cancelled"}), 409
    response = send_file(generate_invoice_pdf(invoice), mimetype="application/pdf", as_attachment=True,
                         download_name=f"{invoice.invoice_number}.pdf")
    response.headers["Cache-Control"] = "private, no-store"
    return response
