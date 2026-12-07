import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { UserRound, ShieldCheck, Save, Eye, EyeOff, Settings as SettingsIcon } from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import { AdminAPI } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import AdminPageHeader from "./AdminPageHeader";

export default function Settings() {
  const { logout } = useAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ name: "", mobile: "", current_password: "", new_password: "", confirm_password: "" });
  useEffect(() => {
    AdminAPI.getProfile().then(({ data }) => setForm(previous => ({...previous, name: data.data.name, mobile: data.data.mobile}))).catch(() => { setLoadError(true); toast.error("Unable to load admin profile"); }).finally(() => setLoading(false));
  }, []);
  const updateProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (form.new_password !== form.confirm_password) { toast.error("Passwords do not match"); return; }
    if (form.new_password && form.new_password.length < 8) { toast.error("Password must contain at least 8 characters"); return; }
    setSaving(true);
    try { const { data } = await AdminAPI.updateProfile({name: form.name, mobile: form.mobile, current_password: form.current_password, new_password: form.new_password}); toast.success(data.message); logout(); }
    catch (error) { toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Profile update failed" : "Profile update failed"); }
    finally { setSaving(false); }
  };
  if (loading) return <div className="ka-page"><div className="card ka-empty">Loading admin profile...</div></div>;
  if (loadError) return <div className="ka-page"><div className="card text-red-600 ka-empty">Unable to load profile. Please refresh the page.</div></div>;

  return <div className="ka-page ka-settings">
    <AdminPageHeader title="Account Settings" subtitle="Manage your administrator account and security." label="ACCOUNT PREFERENCES" icon={SettingsIcon}/>
    <form onSubmit={updateProfile} className="space-y-6">
      <div className="card"><div className="ka-form-heading"><span className="ka-avatar ka-avatar-large"><UserRound size={24}/></span><div><h2 className="text-xl font-bold">Personal Information</h2><p className="text-sm text-slate-500">Update your administrator details</p></div></div><div className="grid md:grid-cols-2 gap-5">
        <div><label htmlFor="admin-name" className="field-label">Admin Name</label><input id="admin-name" className="form-input" value={form.name} maxLength={100} onChange={e => setForm({...form, name:e.target.value})} required/></div>
        <div><label htmlFor="admin-mobile" className="field-label">Mobile Number</label><input id="admin-mobile" type="tel" className="form-input" value={form.mobile} maxLength={10} pattern="[6-9][0-9]{9}" onChange={e => setForm({...form, mobile:e.target.value})} required/></div>
      </div></div>
      <div className="card"><div className="ka-form-heading"><span className="ka-avatar ka-avatar-large ka-security-icon"><ShieldCheck size={24}/></span><div><h2 className="text-xl font-bold">Password &amp; Security</h2><p className="text-sm text-slate-500">Change your administrator password</p></div></div><div className="space-y-5">
        <div><label htmlFor="current-password" className="field-label">Current Password</label><div className="relative"><input id="current-password" type={showPassword ? "text" : "password"} className="form-input pr-12" placeholder="Enter current password" autoComplete="current-password" value={form.current_password} onChange={e => setForm({...form,current_password:e.target.value})} required/><button type="button" aria-label="Toggle password visibility" className="absolute right-4 top-3 text-slate-500" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={20}/> : <Eye size={20}/>}</button></div></div>
        <div className="grid md:grid-cols-2 gap-5"><div><label htmlFor="new-password" className="field-label">New Password</label><input id="new-password" type="password" className="form-input" placeholder="Minimum 8 characters" autoComplete="new-password" minLength={8} value={form.new_password} onChange={e => setForm({...form,new_password:e.target.value})}/></div><div><label htmlFor="confirm-password" className="field-label">Confirm New Password</label><input id="confirm-password" type="password" className="form-input" placeholder="Confirm new password" autoComplete="new-password" value={form.confirm_password} onChange={e => setForm({...form,confirm_password:e.target.value})} required={Boolean(form.new_password)}/></div></div>
        <p className="text-sm text-slate-500">Leave the new password fields empty if you only want to update your name or mobile number.</p>
      </div></div>
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 flex items-start gap-3"><ShieldCheck size={22} className="shrink-0"/><p>After saving your changes, you will be logged out. Please sign in again using your updated credentials.</p></div>
      <button type="submit" disabled={saving} className="primary-btn flex items-center gap-2"><Save size={20}/>{saving ? "Saving Changes..." : "Save Changes"}</button>
    </form>
  </div>;
}
