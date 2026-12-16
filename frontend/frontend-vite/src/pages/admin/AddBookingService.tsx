import { useEffect, useId, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { AdminBookingAPI } from "../../services/adminBookingAPI";
import type { BookingService } from "../../services/adminBookingAPI";

type Props = {
  existingIds: number[];
  disabled?: boolean;
  pricedOnly?: boolean;
  onAdd: (serviceId: number) => Promise<void>;
};

export default function AddBookingService({ existingIds, disabled, pricedOnly, onAdd }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [services, setServices] = useState<BookingService[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    AdminBookingAPI.services()
      .then(({ data }) => { if (!cancelled) setServices(data.data); })
      .catch(() => { if (!cancelled) setLoadError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open]);

  const options = services.filter(service =>
    !existingIds.includes(service.id) && (!pricedOnly || Number(service.price) > 0)
  );

  async function save() {
    if (disabled || saving || !options.some(service => service.id === Number(selected))) return;
    setSaving(true);
    try {
      await onAdd(Number(selected));
      setSelected("");
      setOpen(false);
      toast.success("Service added");
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Unable to add service" : "Unable to add service");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return <button type="button" className="secondary-btn" disabled={disabled} onClick={() => setOpen(true)}>+ Add Service</button>;
  }

  return (
    <div className="rounded-xl border border-sky-200 p-3 space-y-2">
      <label className="field-label" htmlFor={id}>Service</label>
      <select id={id} value={selected} className="form-input" disabled={disabled || loading || saving || loadError} onChange={event => setSelected(event.target.value)}>
        <option value="">{loading ? "Loading services…" : "Select a service"}</option>
        {options.map(service => (
          <option key={service.id} value={service.id}>
            {service.name} · {service.price === null ? "On request" : `₹${service.price}`}
          </option>
        ))}
      </select>
      {loadError && <p role="alert">Unable to load services. Close and reopen to retry.</p>}
      {!loadError && !loading && options.length === 0 && <p>No additional services available.</p>}
      <div className="flex gap-2">
        <button type="button" className="primary-btn" onClick={() => void save()} disabled={!selected || disabled || saving || loading || loadError}>{saving ? "Adding…" : "Add to booking"}</button>
        <button type="button" className="secondary-btn" disabled={saving} onClick={() => { setSelected(""); setOpen(false); }}>Cancel</button>
      </div>
    </div>
  );
}
