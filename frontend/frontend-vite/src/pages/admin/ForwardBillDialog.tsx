import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import api, { ManagementAPI } from "../../services/api";

interface StaffMember {
  id: number;
  name: string;
  mobile: string;
  is_active: boolean;
}

interface ForwardBillDialogProps {
  invoiceId: number;
  invoiceNumber: string;
  onClose: () => void;
}

export default function ForwardBillDialog({
  invoiceId,
  invoiceNumber,
  onClose,
}: ForwardBillDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [recipient, setRecipient] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    let active = true;
    ManagementAPI.getAll()
      .then(({ data }) => {
        if (active) setStaff((data.data as StaffMember[]).filter(member => member.is_active));
      })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function forward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recipient || saving) return;
    setSaving(true);
    try {
      await api.post(`/invoices/${invoiceId}/forward-to-staff`, { staff_user_id: Number(recipient) });
      toast.success(`Bill ${invoiceNumber} forwarded`);
      onClose();
    } catch (error) {
      toast.error(axios.isAxiosError(error) && typeof error.response?.data?.message === "string"
        ? error.response.data.message
        : "Unable to forward bill");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-slate-950/50"
      aria-labelledby="forward-bill-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <h2 id="forward-bill-title" className="text-xl font-bold">Forward bill {invoiceNumber}</h2>
      <p className="my-3 text-sm text-slate-600">The selected staff member can download this bill and share it with the customer.</p>
      <form onSubmit={forward} className="space-y-4">
        <div>
          <label htmlFor="bill-recipient" className="field-label">Staff member</label>
          <select id="bill-recipient" className="form-input" required value={recipient}
            disabled={loading || saving || failed || staff.length === 0}
            onChange={event => setRecipient(event.target.value)}>
            <option value="">{loading ? "Loading staff…" : "Select staff member"}</option>
            {staff.map(member => <option key={member.id} value={member.id}>{member.name} · {member.mobile}</option>)}
          </select>
        </div>
        {failed && <p role="alert" className="text-sm text-red-700">Unable to load staff. Close and reopen to retry.</p>}
        {!loading && !failed && staff.length === 0 && <p className="text-sm text-slate-600">No active staff members.</p>}
        <div className="flex flex-wrap gap-2">
          <button className="primary-btn" type="submit" disabled={!recipient || saving}>{saving ? "Forwarding…" : "Forward bill"}</button>
          <button className="secondary-btn" type="button" disabled={saving} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
