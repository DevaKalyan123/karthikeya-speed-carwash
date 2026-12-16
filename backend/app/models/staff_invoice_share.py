from app.extensions import db


class StaffInvoiceShare(db.Model):
    __tablename__ = "staff_invoice_shares"

    invoice_id = db.Column(db.Integer, db.ForeignKey("invoices.id", ondelete="CASCADE"), primary_key=True)
    staff_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    shared_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    shared_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())
