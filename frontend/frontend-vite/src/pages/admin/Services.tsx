import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Plus, Search, Pencil, X, Wrench, CheckCircle2, Ban, IndianRupee } from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import { ServiceAPI } from "../../services/api";
import type { Service } from "../../types";
import AdminPageHeader, { AdminMetric } from "./AdminPageHeader";

const initialForm = { service_name: "", description: "", price: "" };

export default function Services() {
  const [services, setServices] = useState<Service[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [form, setForm] = useState(initialForm);

  const loadServices = async () => {
    setLoading(true); setLoadError(false);
    try { const { data } = await ServiceAPI.getAllAdmin(); setServices(data.data); }
    catch { setLoadError(true); toast.error("Unable to load services"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void loadServices(); }, []);
  const openAddModal = () => { setEditingService(null); setForm(initialForm); setModalOpen(true); };
  const openEditModal = (service: Service) => {
    setEditingService(service); setForm({ service_name: service.service_name, description: service.description || "", price: service.price ?? "" }); setModalOpen(true);
  };
  const closeModal = () => { if (saving) return; setModalOpen(false); setEditingService(null); setForm(initialForm); };
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (!form.service_name.trim()) { toast.error("Service name is required"); return; }
    if (!/^\d+(\.\d{1,2})?$/.test(form.price) || Number(form.price) > 9999999999.99) { toast.error("Enter a valid service price"); return; }
    setSaving(true);
    try {
      const payload = { service_name: form.service_name.trim(), description: form.description.trim(), price: form.price };
      if (editingService) { await ServiceAPI.update(editingService.id, payload); toast.success("Service updated successfully"); }
      else { await ServiceAPI.add(payload); toast.success("Service added successfully"); }
      setModalOpen(false); setEditingService(null); setForm(initialForm); await loadServices();
    } catch (error) { toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Unable to save service" : "Unable to save service"); }
    finally { setSaving(false); }
  };
  const toggleStatus = async (service: Service) => {
    if (!window.confirm(`Are you sure you want to ${service.is_active ? "deactivate" : "activate"} this service?`)) return;
    setUpdatingId(service.id);
    try { await ServiceAPI.update(service.id, { is_active: !service.is_active }); toast.success(service.is_active ? "Service deactivated" : "Service activated"); await loadServices(); }
    catch { toast.error("Unable to update service status"); }
    finally { setUpdatingId(null); }
  };
  const filteredServices = services.filter(service => service.service_name.toLowerCase().includes(search.toLowerCase()));
  const activeCount = services.filter(service => service.is_active).length;
  const formatPrice = (price: string | null) => price === null ? "Not configured" : Number(price).toLocaleString("en-IN", { style: "currency", currency: "INR" });

  return <div className="ka-page">
    <AdminPageHeader title="Service Management" subtitle="Manage your car wash service catalogue, pricing and availability." label="SERVICE CATALOGUE" icon={Wrench}><button className="ka-hero-primary" onClick={openAddModal}><Plus size={20}/> Add Service</button></AdminPageHeader>
    <div className="ka-metrics"><AdminMetric label="Total Services" value={loading || loadError ? "—" : services.length} icon={Wrench}/><AdminMetric label="Active Services" value={loading || loadError ? "—" : activeCount} icon={CheckCircle2} tone="green"/><AdminMetric label="Inactive Services" value={loading || loadError ? "—" : services.length-activeCount} icon={Ban} tone="red"/></div>
    <div className="ka-toolbar"><div className="ka-search"><Search size={20}/><input aria-label="Search services" placeholder="Search services..." value={search} onChange={e => setSearch(e.target.value)}/></div></div>
    <div className="card overflow-x-auto">
      {loading ? <p className="ka-empty">Loading services...</p> : loadError ? <div className="ka-empty"><p className="text-red-600">Unable to load services</p><button className="secondary-btn mt-4" onClick={loadServices}>Retry</button></div> : <table className="data-table"><thead><tr><th>ID</th><th>Service Name</th><th>Description</th><th>Starting Price</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filteredServices.map(service => <tr key={service.id}><td>{service.id}</td><td className="font-semibold"><div className="ka-person"><span className="ka-avatar"><Wrench size={17}/></span><span>{service.service_name}</span></div></td><td className="max-w-xs whitespace-normal text-slate-500">{service.description || "—"}</td><td className="font-bold text-sky-700">{formatPrice(service.price)}</td><td><span className={`px-3 py-1 rounded-full text-xs font-semibold ${service.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{service.is_active ? "Active" : "Inactive"}</span></td><td><div className="flex items-center gap-3"><button onClick={() => openEditModal(service)} className="ka-inline-action"><Pencil size={16}/> Edit</button><button disabled={updatingId !== null} onClick={() => toggleStatus(service)} className={`px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 ${service.is_active ? "bg-red-50 text-red-600" : "bg-green-50 text-green-600"}`}>{updatingId === service.id ? "Updating..." : service.is_active ? "Deactivate" : "Activate"}</button></div></td></tr>)}</tbody></table>}
      {!loading && !loadError && !filteredServices.length && <div className="ka-empty"><Wrench size={32}/><p>No services found.</p></div>}
    </div>
    {modalOpen && <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"><div role="dialog" aria-modal="true" aria-labelledby="service-modal-title" className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-auto"><div className="flex justify-between items-center mb-6"><h2 id="service-modal-title" className="text-xl font-bold flex items-center gap-2"><Wrench size={22} className="text-sky-600"/>{editingService ? "Edit Service" : "Add New Service"}</h2><button type="button" aria-label="Close dialog" disabled={saving} onClick={closeModal}><X size={22}/></button></div><form onSubmit={handleSubmit} className="space-y-5"><div><label htmlFor="service-name" className="field-label">Service Name</label><input id="service-name" className="form-input" placeholder="Enter service name" value={form.service_name} maxLength={150} onChange={e => setForm({...form, service_name:e.target.value})} required/></div><div><label htmlFor="service-description" className="field-label">Description</label><textarea id="service-description" className="form-input" placeholder="Enter service description" rows={3} value={form.description} onChange={e => setForm({...form, description:e.target.value})}/></div><div><label htmlFor="service-price" className="field-label">Starting Price (INR)</label><div className="relative"><IndianRupee size={18} className="absolute left-3 top-4 text-slate-500"/><input id="service-price" type="number" min="0" max="9999999999.99" step="0.01" className="form-input pl-10" placeholder="Enter amount" value={form.price} onChange={e => setForm({...form, price:e.target.value})} required/></div></div><div className="flex justify-end gap-3 pt-3"><button type="button" className="secondary-btn" disabled={saving} onClick={closeModal}>Cancel</button><button type="submit" className="primary-btn" disabled={saving}>{saving ? "Saving..." : editingService ? "Update Service" : "Add Service"}</button></div></form></div></div>}
  </div>;
}
