import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { LayoutDashboard, ClipboardList, Users, Receipt, LogOut, Menu, X, Settings, Wrench, KeyRound, UserCog, Camera, ChevronRight, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import logo from "../assets/logo.png";
import "./AdminSidebar.css";

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);
  const links = [
    { name: "Dashboard", to: "/admin", icon: LayoutDashboard },
    { name: "Requests", to: "/admin/requests", icon: ClipboardList },
    { name: "Customers", to: "/admin/customers", icon: Users },
    { name: "Billing", to: "/admin/billing", icon: Receipt },
    { name: "Services", to: "/admin/services", icon: Wrench },
    { name: "Before & After Gallery", to: "/admin/gallery", icon: Camera },
    { name: "Management Staff", to: "/admin/management-staff", icon: UserCog },
    { name: "Password Reset Requests", to: "/admin/password-reset-requests", icon: KeyRound },
    { name: "Settings", to: "/admin/settings", icon: Settings },
  ];
  return <div className="min-h-screen bg-slate-50">
    {open && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setOpen(false)}/>}
    <aside id="admin-sidebar" className={`ksb-sidebar fixed inset-y-0 left-0 z-40 w-64 text-white overflow-y-auto transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="ksb-brand"><div className="ksb-logo"><img src={logo} alt="Karthikeya Speed Car Wash & Detail"/></div><button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="ksb-close lg:hidden"><X size={20}/></button></div>
      <div className="ksb-navigation">
        <div className="ksb-workspace"><span><Sparkles size={15}/></span><div><strong>Admin Workspace</strong><small>Car wash operations</small></div></div>
        <nav className="ksb-nav" aria-label="Admin navigation">
          <p className="ksb-label">MAIN MENU</p>
          {links.map(({ name, to, icon: Icon }, index) => <div key={to} className="ksb-nav-item">{index === 6 && <p className="ksb-label ksb-account-label">ADMINISTRATION</p>}<NavLink to={to} end={to === "/admin"} onClick={() => setOpen(false)} className={({ isActive }) => `ksb-link ${isActive ? "ksb-active" : ""}`}><span className="ksb-icon"><Icon size={19} strokeWidth={1.9}/></span><span className="ksb-link-text">{name}</span><ChevronRight size={14} className="ksb-chevron" aria-hidden="true"/></NavLink></div>)}
          <div className="ksb-footer"><button type="button" onClick={logout} className="ksb-logout"><span className="ksb-icon"><LogOut size={19}/></span><span>Logout</span></button></div>
        </nav>
      </div>
    </aside>
    <main className="lg:ml-64 min-w-0"><header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-5 py-4 flex justify-between items-center"><button type="button" className="lg:hidden" aria-label="Open menu" aria-expanded={open} aria-controls="admin-sidebar" onClick={() => setOpen(true)}><Menu/></button><h2 className="font-bold text-lg">Admin Portal</h2><div className="flex items-center gap-3"><div className="hidden sm:flex w-10 h-10 rounded-full bg-sky-100 text-sky-700 items-center justify-center font-bold">{user?.name?.charAt(0).toUpperCase() || "A"}</div><div className="text-right"><p className="font-semibold">{user?.name}</p><p className="text-xs text-slate-500">Administrator</p></div></div></header><div className="p-4 md:p-7"><Outlet/></div></main>
  </div>;
}
