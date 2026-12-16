from app.extensions import db


class Vehicle(db.Model):
    __tablename__ = "vehicles"
    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("customers.id"), nullable=False)
    # Keep the existing physical column for backward compatibility.
    car_name = db.Column(db.String(100), nullable=True)
    vehicle_type = db.Column(db.String(10), nullable=False, default="Car", server_default="Car")
    car_number = db.Column(db.String(20), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    customer = db.relationship("Customer", back_populates="vehicles")
    requests = db.relationship("ServiceRequest", back_populates="vehicle")
    __table_args__ = (
        db.CheckConstraint("vehicle_type IN ('Car', 'Bike')", name="ck_vehicles_vehicle_type"),
        db.UniqueConstraint("customer_id", "car_number", name="uq_vehicles_customer_car_number"),
        db.Index("ix_vehicles_car_number", "car_number"),
    )
