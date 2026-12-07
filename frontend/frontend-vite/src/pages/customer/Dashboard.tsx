import { Link } from "react-router-dom";

import {
  Car,
  Receipt,
  ClipboardList,
  Sparkles,
  ArrowRight,
  Droplets,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import PaymentQRCode from "../../components/PaymentQRCode";

import "./PortalDashboard.css";

const cards = [
  {
    title: "Book a Service",
    description: "Choose the right care for your vehicle.",
    icon: Car,
    to: "/customer/book",
    action: "Book now",
    tone: "blue",
  },
  {
    title: "My Requests",
    description: "Track your bookings and appointment updates.",
    icon: ClipboardList,
    to: "/customer/requests",
    action: "View requests",
    tone: "teal",
  },
  {
    title: "My Bills",
    description: "View and download your invoices.",
    icon: Receipt,
    to: "/customer/bills",
    action: "View bills",
    tone: "violet",
  },
];

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <div className="kp-home">

      {/* Hero Section */}
      <section className="kp-hero">

        <div
          className="kp-hero-decoration"
          aria-hidden="true"
        />

        <div className="kp-hero-copy">

          <span className="kp-eyebrow">
            <Sparkles size={15} />
            KARTHIKEYA SPEED CAR WASH &amp; DETAIL
          </span>

          <h1>
            Welcome, {user?.name || "Customer"}!
          </h1>

          <p>
            Give your car the care it deserves.
            Book your next wash, track your service
            and manage your bills in one place.
          </p>

          <div className="kp-hero-actions">

            <Link
              to="/customer/book"
              className="kp-primary"
            >
              <Car size={19} />
              Book Now
              <ArrowRight size={18} />
            </Link>

            {/* Customer Mobile UPI Payment */}
            <PaymentQRCode
              compact
              customerPayment
            />

          </div>

        </div>

        {/* Animated Vehicle Illustration */}
        <div
          className="kp-visual"
          aria-hidden="true"
        >

          <div className="kp-orbit kp-orbit-one" />

          <div className="kp-orbit kp-orbit-two" />

          <div className="kp-visual-badge">

            <Car size={74} strokeWidth={1.5} />

            <span className="kp-float-drop">
              <Droplets size={27} />
            </span>

            <span className="kp-float-star">
              <Sparkles size={25} />
            </span>

          </div>

          <div className="kp-visual-label">
            WASH • DETAIL • CARE
          </div>

        </div>

      </section>

      {/* Quick Access Section */}
      <section
        className="kp-section"
        aria-labelledby="customer-quick-heading"
      >

        <div className="kp-section-heading">

          <div>
            <span>YOUR GARAGE</span>

            <h2 id="customer-quick-heading">
              Quick access
            </h2>
          </div>

          <p>Manage your car care journey</p>

        </div>

        <div className="kp-card-grid">

          {cards.map(
            ({
              title,
              description,
              icon: Icon,
              to,
              action,
              tone,
            }) => (
              <Link
                to={to}
                key={to}
                className={`kp-action-card kp-tone-${tone}`}
              >

                <span className="kp-card-icon">
                  <Icon size={25} />
                </span>

                <h3>{title}</h3>

                <p>{description}</p>

                <span className="kp-action-link">
                  {action}
                  <ArrowRight size={17} />
                </span>

              </Link>
            )
          )}

        </div>

      </section>

      {/* Information Section */}
      <div className="kp-info">

        <span className="kp-info-icon">
          <Sparkles size={23} />
        </span>

        <div>
          <strong>Ready for a fresh shine?</strong>

          <p>
            Choose from our available services and
            schedule your next visit.
          </p>
        </div>

        <Link to="/customer/book">
          Explore services
          <ArrowRight size={16} />
        </Link>

      </div>

    </div>
  );
}