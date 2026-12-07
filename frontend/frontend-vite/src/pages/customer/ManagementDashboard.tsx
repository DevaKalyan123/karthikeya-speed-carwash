import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Car, ClipboardList, Receipt, Clock, ArrowRight, Sparkles, Droplets, UserCog } from "lucide-react";
import { RequestAPI, InvoiceAPI } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { toast } from "react-toastify";
import PaymentQRCode from "../../components/PaymentQRCode";
import "./PortalDashboard.css";

export default function ManagementDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<{ total: number; pending: number; bills: number } | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([RequestAPI.getMyRequests(), InvoiceAPI.getMyInvoices()]).then(([requests, bills]) => {
      if (!active) return;
      const rows = requests.data.data as { status: string }[];
      setStats({ total: rows.length, pending: rows.filter(row => row.status === "Pending").length, bills: bills.data.data.length });
    }).catch(() => { if (active) toast.error("Unable to load booking summary"); });
    return () => { active = false; };
  }, []);
  return <div className="kp-home">
    <section className="kp-hero">
      <div className="kp-hero-decoration" aria-hidden="true"/>
      <div className="kp-hero-copy"><span className="kp-eyebrow"><UserCog size={16}/> MANAGEMENT PORTAL</span><h1>Welcome, {user?.name || "Staff"}!</h1><p>Manage walk-in bookings, track your service requests and help customers pay at the service centre.</p><div className="kp-hero-actions"><Link to="/management/book" className="kp-primary"><Car size={19}/> New Booking <ArrowRight size={18}/></Link><PaymentQRCode compact /></div></div>
      <div className="kp-visual" aria-hidden="true"><div className="kp-orbit kp-orbit-one"/><div className="kp-orbit kp-orbit-two"/><div className="kp-visual-badge"><Car size={74} strokeWidth={1.5}/><span className="kp-float-drop"><Droplets size={27}/></span><span className="kp-float-star"><Sparkles size={25}/></span></div><div className="kp-visual-label">WALK-IN • BOOK • CARE</div></div>
    </section>
    <section className="kp-section" aria-labelledby="staff-overview-heading"><div className="kp-section-heading"><div><span>BOOKING OVERVIEW</span><h2 id="staff-overview-heading">Your activity</h2></div><p>Your staff-assisted bookings</p></div><div className="kp-card-grid">
      {[{label:"My Bookings",value:stats?.total,icon:ClipboardList,tone:"blue",detail:"Total service bookings"},{label:"Pending Requests",value:stats?.pending,icon:Clock,tone:"amber",detail:"Awaiting service or billing"},{label:"Completed Bills",value:stats?.bills,icon:Receipt,tone:"green",detail:"Completed invoices"}].map(({label,value,icon:Icon,tone,detail}) => <article key={label} className={`kp-action-card kp-stat kp-tone-${tone}`}><span className="kp-card-icon"><Icon size={25}/></span><h3>{label}</h3><strong>{value ?? "—"}</strong><p>{detail}</p></article>)}
    </div></section>
    <section className="kp-section" aria-labelledby="staff-shortcuts-heading"><div className="kp-section-heading"><div><span>WALK-IN SERVICES</span><h2 id="staff-shortcuts-heading">Quick access</h2></div><p>Book and manage customer visits</p></div><div className="kp-card-grid">
      {[{title:"Book Service",description:"Create a booking for a walk-in customer.",to:"/management/book",icon:Car,tone:"blue",action:"Create booking"},{title:"My Requests",description:"View your staff-assisted service requests.",to:"/management/requests",icon:ClipboardList,tone:"teal",action:"View requests"},{title:"My Bills",description:"View completed invoices from your bookings.",to:"/management/bills",icon:Receipt,tone:"violet",action:"View bills"}].map(({title,description,to,icon:Icon,tone,action}) => <Link key={to} to={to} className={`kp-action-card kp-tone-${tone}`}><span className="kp-card-icon"><Icon size={25}/></span><h3>{title}</h3><p>{description}</p><span className="kp-action-link">{action}<ArrowRight size={17}/></span></Link>)}
    </div></section>
    <div className="kp-info"><span className="kp-info-icon"><UserCog size={23}/></span><div><strong>Booking for a customer?</strong><p>Use the customer's own contact and vehicle information. No customer login is required.</p></div></div>
  </div>;
}
