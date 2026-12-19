import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AdminAPI,
} from "../../services/api";
import type {
  AppointmentDetails,
  SlotInput,
} from "../../services/api";
import {
  CalendarDays,
  Clock,
  CheckCircle2,
  Plus,
  Trash2,
  RefreshCw,
  Pencil,
  ClipboardList,
  Car,
  UserRound,
  ArrowUpRight,
  Receipt,
} from "lucide-react";
import { toast } from "react-toastify";
import axios from "axios";
import { AdminRequestListAPI } from "../../services/adminRequestListAPI";
import { AdminBookingAPI } from "../../services/adminBookingAPI";
import type { BookingDetails } from "../../services/adminBookingAPI";
import AddBookingService from "./AddBookingService";
import "./Requests.css";
interface RequestData extends AppointmentDetails {
  request_id: number;
  customer_name: string;
  mobile: string;
  village: string;
  car_name: string;
  car_make?: string;
  vehicle_type?: "Car" | "Bike";
  booking_source?: string;
  booked_by_name?: string | null;
  car_number: string;
  status: string;
  created_at: string;
  invoice_number?: string | null;
  services: {
    service_id: number;
    service_name: string;
    price: string | null;
    amount: string | null;
  }[];
}
const validMoney = (value: string) =>
  /^\d+(\.\d{1,2})?$/.test(value) &&
  Number(value) <= 9999999999.99;
const toPaise = (value: string) =>
  validMoney(value)
    ? Math.round(Number(value) * 100)
    : 0;
const formatMoney = (paise: number) =>
  (paise / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });
const getToday = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
const requestDay = (value: string) => {
  if (!value) return "";
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(date) : "";
};
const formatDate = (value: string | null) => {
  if (!value) return "Not scheduled";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
};
const formatTime = (value: string | null) => {
  if (!value) return "—";
  const [hours, minutes] = value.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${
    hours >= 12 ? "PM" : "AM"
  }`;
};
const statusClass = (status: string) => {
  switch (status) {
    case "Confirmed":
      return "bg-green-100 text-green-700";
    case "Reschedule Requested":
      return "bg-orange-100 text-orange-700";
    case "Cancelled":
      return "bg-red-100 text-red-700";
    default:
      return "bg-sky-100 text-sky-700";
  }
};
export default function Requests() {
  const [requests, setRequests] =
    useState<RequestData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Invoice States
  const [selected, setSelected] =
    useState<RequestData | null>(null);
  const [amounts, setAmounts] =
    useState<Record<number, string>>({});
  const [discount, setDiscount] = useState("");
  const [saving, setSaving] = useState(false);
  const [openingId, setOpeningId] =
    useState<number | null>(null);
  // Appointment States
  const [appointmentRequest, setAppointmentRequest] =
    useState<RequestData | null>(null);
  const [slots, setSlots] =
    useState<SlotInput[]>([]);
  const [appointmentSaving, setAppointmentSaving] =
    useState(false);
  const [confirmingId, setConfirmingId] =
    useState<number | null>(null);
  const [searchParams] = useSearchParams();
  const opensPending = searchParams.get("status") === "pending";
  const [filter, setFilter] = useState(opensPending ? "Pending" : "All");
  const [period, setPeriod] = useState<"today" | "month" | "all" | "date">(
    opensPending ? "all" : "today"
  );
  const [selectedDate, setSelectedDate] = useState(getToday);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RequestData | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [vehicleTarget, setVehicleTarget] = useState<RequestData | null>(null);
  const [details, setDetails] = useState<BookingDetails>({
    customer_name: "", mobile: "", car_make: "", car_number: "",
  });
  const [correcting, setCorrecting] = useState(false);
  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data } = await AdminRequestListAPI.getAll();
      setRequests((data.data as RequestData[]).filter(req => req.status !== "Cancelled" && req.appointment_status !== "Cancelled"));
    } catch {
      setLoadError(true);
      toast.error("Unable to load requests");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const removeRequest = async (req: RequestData) => {
    if (removingId !== null || loading || loadError) return;
    const message = req.status === "Pending" ? "Cancel this request and remove it from the list? Service history will be retained." : "Remove this request from the list? Existing invoices, payments and service history will be retained.";
    if (!window.confirm(`${req.customer_name} · ${req.car_number}\n${message}`)) return;
    setRemovingId(req.request_id);
    try {
      const { data } = await AdminRequestListAPI.remove(req.request_id);
      setRequests(previous => previous.filter(item => item.request_id !== req.request_id));
      toast.success(data.message);
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Unable to remove request" : "Unable to remove request");
    } finally { setRemovingId(null); }
  };
  const openDetails = (req: RequestData) => {
    setDetails({
      customer_name: req.customer_name || "",
      mobile: req.mobile || "",
      car_make: req.car_make || req.car_name || "",
      car_number: req.car_number || "",
    });
    setVehicleTarget(req);
  };

  const saveDetails = async () => {
    if (!vehicleTarget || correcting) return;
    setCorrecting(true);
    try {
      const { data } = await AdminBookingAPI.editDetails(vehicleTarget.request_id, details);
      setRequests(previous => previous.map(item => item.request_id === vehicleTarget.request_id ? data.data : item));
      setVehicleTarget(null);
      toast.success(data.message);
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Unable to save request details" : "Unable to save request details");
    } finally {
      setCorrecting(false);
    }
  };

  const addRequestService = async (req: RequestData, serviceId: number) => {
    const { data } = await AdminBookingAPI.addRequestService(req.request_id, serviceId);
    setRequests(previous => previous.map(item => item.request_id === req.request_id ? data.data : item));
  };

  const cancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const { data } = await AdminAPI.cancelRequest(cancelTarget.request_id, cancelReason.trim() || undefined);
      setRequests(previous => previous.filter(req => req.request_id !== cancelTarget.request_id));
      setCancelTarget(null);
      toast.success(data.message || "Request cancelled");
      await load();
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Unable to cancel request" : "Unable to cancel request");
    } finally { setCancelling(false); }
  };
  // ==========================================
  // ACCEPT APPOINTMENT
  // ==========================================
  const acceptAppointment = async (
    requestId: number
  ) => {
    if (confirmingId !== null) return;
    setConfirmingId(requestId);
    try {
      const { data } =
        await AdminAPI.acceptAppointment(requestId);
      toast.success(data.message);
      await load();
    } catch (error) {
      toast.error(
        axios.isAxiosError(error)
          ? error.response?.data?.message ||
              "Unable to confirm appointment"
          : "Unable to confirm appointment"
      );
    } finally {
      setConfirmingId(null);
    }
  };
  // ==========================================
  // OPEN SUGGEST SLOTS MODAL
  // ==========================================
  const openSuggestSlots = (
    req: RequestData
  ) => {
    setAppointmentRequest(req);
    setSlots([
      {
        appointment_date:
          req.appointment_date &&
          req.appointment_date >= getToday()
            ? req.appointment_date
            : getToday(),
        start_time: "",
        end_time: "",
      },
    ]);
  };
  const updateSlot = (
    index: number,
    field: keyof SlotInput,
    value: string
  ) => {
    setSlots((previous) =>
      previous.map((slot, i) =>
        i === index
          ? { ...slot, [field]: value }
          : slot
      )
    );
  };
  const addSlot = () => {
    if (slots.length >= 10) {
      toast.error("Maximum 10 time slots allowed");
      return;
    }
    setSlots((previous) => [
      ...previous,
      {
        appointment_date:
          previous[previous.length - 1]?.appointment_date ||
          getToday(),
        start_time: "",
        end_time: "",
      },
    ]);
  };
  const removeSlot = (index: number) => {
    setSlots((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };
  // ==========================================
  // SUBMIT ALTERNATIVE SLOTS
  // ==========================================
  const submitSlots = async () => {
    if (!appointmentRequest || appointmentSaving) return;
    if (!slots.length) {
      toast.error("Add at least one time slot");
      return;
    }
    for (const slot of slots) {
      if (
        !slot.appointment_date ||
        !slot.start_time ||
        !slot.end_time
      ) {
        toast.error("Enter all slot details");
        return;
      }
      if (slot.end_time <= slot.start_time) {
        toast.error(
          "End time must be after start time"
        );
        return;
      }
      const start = new Date(
        `${slot.appointment_date}T${slot.start_time}:00+05:30`
      );
      if (
        !Number.isFinite(start.getTime()) ||
        start.getTime() <= Date.now()
      ) {
        toast.error("Select future time slots");
        return;
      }
    }
    const uniqueSlots = new Set(
      slots.map((slot) =>
        `${slot.appointment_date}-${slot.start_time}-${slot.end_time}`
      )
    );
    if (uniqueSlots.size !== slots.length) {
      toast.error("Duplicate time slots are not allowed");
      return;
    }
    setAppointmentSaving(true);
    try {
      const { data } = await AdminAPI.suggestSlots(
        appointmentRequest.request_id,
        slots
      );
      toast.success(data.message);
      setAppointmentRequest(null);
      setSlots([]);
      await load();
    } catch (error) {
      toast.error(
        axios.isAxiosError(error)
          ? error.response?.data?.message ||
              "Unable to suggest slots"
          : "Unable to suggest slots"
      );
    } finally {
      setAppointmentSaving(false);
    }
  };
  // ==========================================
  // OPEN INVOICE
  // ==========================================
  const openInvoice = async (requestId: number) => {
    setOpeningId(requestId);
    try {
      const { data } = await AdminAPI.getRequest(
        requestId
      );
      const req: RequestData = data.data;
      if (
        req.status !== "Pending" ||
        !["Confirmed", "Not Scheduled"].includes(
          req.appointment_status
        )
      ) {
        toast.error("Confirm appointment before generating invoice");
        await load();
        return;
      }
      const initialAmounts: Record<number, string> = {};
      req.services.forEach((service) => {
        initialAmounts[service.service_id] =
          service.amount ?? service.price ?? "";
      });
      setAmounts(initialAmounts);
      setDiscount("");
      setSelected(req);
    } catch {
      toast.error("Unable to load service prices");
    } finally {
      setOpeningId(null);
    }
  };
  const subtotal = Object.values(amounts).reduce(
    (sum, value) => sum + toPaise(value),
    0
  );
  const discountAmount = toPaise(discount);
  const finalAmount = subtotal - discountAmount;
  // ==========================================
  // GENERATE INVOICE
  // ==========================================
  const generate = async () => {
    if (!selected || saving) return;
    const services = selected.services.map((item) => ({
      service_id: item.service_id,
      amount: amounts[item.service_id] ?? "",
    }));
    if (
      services.some(
        (item) => !validMoney(item.amount)
      )
    ) {
      toast.error("Enter valid amounts for all services");
      return;
    }
    if (subtotal > 999999999999) {
      toast.error("Subtotal exceeds allowed limit");
      return;
    }
    if (
      discount !== "" &&
      !validMoney(discount)
    ) {
      toast.error("Enter a valid discount amount");
      return;
    }
    if (discountAmount > subtotal) {
      toast.error("Discount cannot exceed subtotal");
      return;
    }
    setSaving(true);
    try {
      await AdminAPI.generateInvoice(
        selected.request_id,
        {
          services,
          discount_amount:
            (discountAmount / 100).toFixed(2),
        }
      );
      toast.success("Invoice generated successfully");
      setSelected(null);
      setAmounts({});
      setDiscount("");
      await load();
    } catch (error) {
      toast.error(
        axios.isAxiosError(error)
          ? error.response?.data?.message ||
              "Invoice generation failed"
          : "Invoice generation failed"
      );
    } finally {
      setSaving(false);
    }
  };
  const today = getToday();
  const month = today.slice(0, 7);
  const todayRequests = requests.filter(req => requestDay(req.created_at) === today);
  const monthRequests = requests.filter(req => requestDay(req.created_at).slice(0, 7) === month);
  const periodRequests = period === "today" ? todayRequests : period === "month" ? monthRequests : period === "date" ? requests.filter(req => requestDay(req.created_at) === selectedDate) : requests;
  const filteredRequests = periodRequests.filter(req => {
    if (filter === "All") return true;
    if (filter === "Pending" || filter === "Billed" || filter === "Bill Deleted") {
      return req.status === filter;
    }
    return req.status === "Pending" &&
      (req.appointment_status || "Not Scheduled") === filter;
  });
  return (
    <div className="kr-requests">
      {/* Page Header */}
      <div className="kr-hero">
        <div>
          <span className="kr-eyebrow"><ClipboardList size={15}/> SERVICE OPERATIONS</span>
          <h1 className="page-title">
            Service Requests
          </h1>
          <p className="kr-hero-description">
            Manage appointments and generate customer invoices.
          </p>
        </div>
        <div className="kr-hero-actions"><Link to="/admin/book" className="kr-add"><Plus size={19}/> Add Service Request</Link><button
          className="kr-refresh"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw size={18} className={loading ? "kr-spin" : ""} />
          Refresh
        </button></div>
      </div>
      <div className="kr-stats">
        {([{key:"today", title:"Today's Requests", count:todayRequests.length, caption:"Received today", icon:Clock}, {key:"month", title:"This Month's Requests", count:monthRequests.length, caption:"Current calendar month", icon:CalendarDays}, {key:"all", title:"All Requests", count:requests.length, caption:"All received dates", icon:ClipboardList}] as const).map(({icon: Icon, ...item}) => <button type="button" key={item.key} onClick={() => { setPeriod(item.key); }} aria-pressed={period === item.key} className={`kr-stat ${period === item.key ? "kr-stat-active" : ""}`}><span className="kr-stat-icon"><Icon size={21}/></span><ArrowUpRight size={18} className="kr-stat-arrow"/><span className="kr-stat-label">{item.title}</span><strong className="kr-stat-value">{loading || loadError ? "—" : item.count}</strong><small>{item.caption}</small></button>)}
      </div>
      <div className="kr-filter-panel"><div className="kr-date-control"><CalendarDays size={20}/><label htmlFor="request-date" className="font-semibold">Request received date (IST)</label><input id="request-date" type="date" className="form-input w-auto" value={period === "date" ? selectedDate : period === "today" ? today : ""} onChange={e => { if (e.target.value) { setSelectedDate(e.target.value); setPeriod("date"); } else setPeriod("all"); }}/><span className="kr-result-count">{loading || loadError ? "—" : `${periodRequests.length} requests · ${filteredRequests.length} shown`}</span></div><p className="kr-filter-note">Counts include billed requests, but exclude cancelled or removed requests. Based on the date received, not appointment date.</p></div>
      {/* Filters */}
      <div className="kr-filters" aria-label="Request and appointment status filters">
        {[
          "All",
          "Pending",
          "Reschedule Requested",
          "Confirmed",
          "Not Scheduled",
          "Billed",
          "Bill Deleted",
        ].map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => {
              setFilter(item);
              if (item === "Pending") setPeriod("all");
            }}
            className={`kr-filter ${
              filter === item
                ? "kr-filter-active"
                : ""
            }`}
          >
            {item}
          </button>
        ))}
      </div>
      {loading && <div className="kr-empty"><RefreshCw size={26} className="kr-spin"/><p>Loading requests...</p></div>}
      {!loading && loadError && (
        <p className="kr-error">
          Unable to load requests. Please refresh.
        </p>
      )}
      {/* Request Cards */}
      <div className="kr-request-list">
        {!loading && !loadError && filteredRequests.map((req) => (
          <article key={req.request_id} className="kr-request-card" data-state={req.status === "Pending" ? req.appointment_status : req.status}>
            <div className="kr-card-header">
              <div className="kr-customer"><span className="kr-avatar"><UserRound size={23}/></span><div><small>REQUEST #{req.request_id}</small><h2>{req.customer_name || "Walk-in Customer"}</h2></div></div>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                statusClass(req.appointment_status || "Not Scheduled")
              }`}>
                {req.appointment_status === "Pending"
                  ? "Pending Approval"
                  : req.appointment_status || "Not Scheduled"}
              </span>
            </div>
            <dl className="kr-contact grid grid-cols-2 gap-x-3 gap-y-2">
              <div><dt className="font-semibold">Mobile</dt><dd>{req.mobile?.trim() || "—"}</dd></div>
              <div><dt className="font-semibold">Village / City</dt><dd>{req.village?.trim() || "—"}</dd></div>
              <div><dt className="font-semibold">Request Status</dt><dd>{req.status}</dd></div>
              <div><dt className="font-semibold">Appointment Status</dt><dd>{req.appointment_status || "Not Scheduled"}</dd></div>
            </dl>
            <p className="kr-source">{req.booking_source === "Management" || req.booking_source === "Admin" ? `Walk-in · Booked by ${req.booked_by_name || req.booking_source}` : "Customer booking"}</p>
            <div className="kr-vehicle"><span className="kr-vehicle-icon"><Car size={23}/></span><div>
            <p className="kr-vehicle-make">
              {req.vehicle_type || "Car"} Make: {req.car_make || req.car_name || "—"}
            </p>
            <p className="kr-vehicle-number">{req.vehicle_type || "Car"} Number: <strong>{req.car_number || "—"}</strong></p>
            <p className="text-xs text-slate-500 mt-2">Received: {formatDate(requestDay(req.created_at) || null)}</p>
            {req.status !== "Pending" && <p className="text-sm font-semibold mt-2 text-sky-700">{req.status}{req.invoice_number ? ` · ${req.invoice_number}` : ""}</p>}
            {req.status === "Pending" && <button type="button" className="text-sky-700 font-semibold text-sm inline-flex items-center gap-1 mt-2" disabled={loading || correcting} onClick={() => openDetails(req)}><Pencil size={16}/> Edit Request Details</button>}
            </div></div>
            {/* Appointment Details */}
            <div className="kr-appointment space-y-3">
              <span className="kr-section-label">APPOINTMENT</span>
              <div className="flex items-center gap-2">
                <CalendarDays
                  size={19}
                  className="text-sky-600"
                />
                <span>
                  {formatDate(req.appointment_date)}
                </span>
              </div>
              {(req.confirmed_start_time || req.preferred_start_time) && <div className="flex items-center gap-2">
                <Clock
                  size={19}
                  className="text-sky-600"
                />
                <span>
                  {formatTime(
                    req.appointment_status === "Confirmed"
                      ? req.confirmed_start_time
                      : req.preferred_start_time
                  )}
                  {(req.confirmed_end_time || req.preferred_end_time) && ` - ${formatTime(req.confirmed_end_time || req.preferred_end_time)}`}
                </span>
              </div>}
              {req.appointment_status === "Confirmed" && (
                <p className="flex items-center gap-2 text-green-700 text-sm font-semibold">
                  <CheckCircle2 size={18} />
                  Appointment Confirmed
                </p>
              )}
              {req.appointment_status === "Reschedule Requested" && (
                <div className="text-sm text-orange-700">
                  <p className="font-semibold">
                    Waiting for customer slot selection
                  </p>
                  <div className="space-y-2 mt-3">
                    {req.appointment_slots.map((slot) => (
                      <div key={slot.id}>
                        {formatDate(slot.appointment_date)}
                        {" · "}
                        {formatTime(slot.start_time)}
                        {" - "}
                        {formatTime(slot.end_time)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Services and Price */}
            <div className="kr-section-label kr-services-title"><Receipt size={16}/> SELECTED SERVICES</div>
            <ul className="kr-services">
              {req.services.map((service) => (
                <li
                  key={service.service_id}
                  className="kr-service-row"
                >
                  <span>{service.service_name}</span>
                  <span className="font-semibold text-sky-700">
                    {service.price !== null
                      ? formatMoney(toPaise(service.price))
                      : "On request"}
                  </span>
                </li>
              ))}
            </ul>
            {req.status === "Pending" && (
              <div className="mt-3">
                <AddBookingService
                  existingIds={req.services.map(service => service.service_id)}
                  disabled={loading || correcting || removingId !== null}
                  onAdd={serviceId => addRequestService(req, serviceId)}
                />
              </div>
            )}
            {/* Appointment Actions */}
            <div className="kr-card-actions">
              {req.status === "Pending" && req.appointment_status === "Pending" && (
                <>
                  <button
                    className="bg-green-600 hover:bg-green-700 text-white rounded-xl px-4 py-3 font-semibold disabled:opacity-50"
                    disabled={confirmingId !== null || loading || loadError || cancelling}
                    onClick={() =>
                      acceptAppointment(req.request_id)
                    }
                  >
                    {confirmingId === req.request_id
                      ? "Confirming..."
                      : "Accept Appointment"}
                  </button>
                  <button
                    className="secondary-btn"
                    disabled={confirmingId !== null || loading || loadError || cancelling}
                    onClick={() =>
                      openSuggestSlots(req)
                    }
                  >
                    Suggest Time Slots
                  </button>
                </>
              )}
              {req.status === "Pending" && req.appointment_status === "Reschedule Requested" && (
                <button
                  className="secondary-btn"
                  onClick={() =>
                    openSuggestSlots(req)
                  }
                >
                  Update Suggested Slots
                </button>
              )}
              {req.status === "Pending" && ["Confirmed", "Not Scheduled"].includes(
                req.appointment_status
              ) && (
                <button
                  className="primary-btn"
                  disabled={openingId !== null || loading || loadError || cancelling}
                  onClick={() =>
                    openInvoice(req.request_id)
                  }
                >
                  {openingId === req.request_id
                    ? "Loading..."
                    : "Generate Invoice"}
                </button>
              )}
              {req.can_cancel && <button type="button" className="rounded-xl px-4 py-3 border border-red-200 text-red-700 font-semibold hover:bg-red-50 disabled:opacity-50" disabled={loading || loadError || cancelling || confirmingId !== null || openingId !== null} onClick={() => { setCancelTarget(req); setCancelReason(""); }}>Cancel Request</button>}
              <button type="button" className="rounded-xl px-4 py-3 border border-red-200 text-red-700 font-semibold hover:bg-red-50 disabled:opacity-50 inline-flex items-center gap-2" disabled={loading || loadError || removingId !== null || cancelling || confirmingId !== null || openingId !== null || correcting || saving || appointmentSaving} onClick={() => removeRequest(req)}><Trash2 size={16}/>{removingId === req.request_id ? "Removing..." : "Delete Request"}</button>
            </div>
          </article>
        ))}
      </div>
      {!loading &&
        !loadError &&
        filteredRequests.length === 0 && (
          <div className="kr-empty"><ClipboardList size={34}/><h3>No service requests found</h3><p>Choose a different date or status to see more requests.</p></div>
        )}
      {cancelTarget && <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"><div role="dialog" aria-modal="true" aria-label="Cancel service request" className="bg-white rounded-2xl p-6 w-full max-w-md"><h2 className="text-xl font-bold">Cancel Service Request?</h2><p className="text-slate-600 mt-3">{cancelTarget.customer_name} · {cancelTarget.car_number}. This releases the appointment slot and removes this request from active requests.</p><label className="field-label mt-4" htmlFor="cancel-reason">Reason (optional)</label><textarea id="cancel-reason" className="form-input" maxLength={250} rows={3} placeholder="E.g. Customer did not arrive" value={cancelReason} disabled={cancelling} onChange={e => setCancelReason(e.target.value)}/><div className="flex gap-3 mt-5"><button className="bg-red-600 text-white rounded-xl px-4 py-3 font-semibold disabled:opacity-50" disabled={cancelling} onClick={cancel}>{cancelling ? "Cancelling..." : "Confirm Cancellation"}</button><button className="secondary-btn" disabled={cancelling} onClick={() => setCancelTarget(null)}>Keep Request</button></div></div></div>}
      {/* ======================================
          ALTERNATIVE SLOT MODAL
      ====================================== */}
      {vehicleTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-request-title"
            className="bg-white rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-auto"
            onSubmit={event => { event.preventDefault(); void saveDetails(); }}
          >
            <h2 id="edit-request-title" className="text-xl font-bold">Edit Request Details</h2>
            <label className="field-label mt-4" htmlFor="booking-customer-name">Customer Name</label>
            <input id="booking-customer-name" className="form-input" required maxLength={100} value={details.customer_name} disabled={correcting} onChange={event => setDetails({ ...details, customer_name: event.target.value })} />
            <label className="field-label mt-3" htmlFor="booking-mobile">Mobile Number (Optional)</label>
            <input id="booking-mobile" className="form-input" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={details.mobile} disabled={correcting} onChange={event => setDetails({ ...details, mobile: event.target.value })} />
            <label className="field-label mt-3" htmlFor="booking-vehicle-make">Car Make / Model</label>
            <input id="booking-vehicle-make" className="form-input" required maxLength={100} value={details.car_make} disabled={correcting} onChange={event => setDetails({ ...details, car_make: event.target.value })} />
            <label className="field-label mt-3" htmlFor="booking-vehicle-number">Vehicle Number</label>
            <input id="booking-vehicle-number" className="form-input uppercase" required maxLength={20} value={details.car_number} disabled={correcting} onChange={event => setDetails({ ...details, car_number: event.target.value.toUpperCase() })} />
            <div className="flex gap-3 mt-5">
              <button type="submit" className="primary-btn" disabled={correcting}>{correcting ? "Saving…" : "Save Details"}</button>
              <button type="button" className="secondary-btn" disabled={correcting} onClick={() => setVehicleTarget(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
      {appointmentRequest && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xl max-h-[90vh] overflow-auto">
            <h2 className="text-xl font-bold">
              Suggest Alternative Time Slots
            </h2>
            <p className="text-slate-500 text-sm mt-2 mb-5">
              Customer: {appointmentRequest.customer_name}
            </p>
            <div className="space-y-4">
              {slots.map((slot, index) => (
                <div
                  key={index}
                  className="border border-slate-200 rounded-xl p-4"
                >
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold">
                      Time Slot {index + 1}
                    </h3>
                    <button
                      type="button"
                      aria-label={`Remove slot ${index + 1}`}
                      className="text-red-600"
                      disabled={
                        slots.length === 1 ||
                        appointmentSaving
                      }
                      onClick={() => removeSlot(index)}
                    >
                      <Trash2 size={19} />
                    </button>
                  </div>
                  <label className="field-label">
                    Appointment Date
                  </label>
                  <input
                    type="date"
                    min={getToday()}
                    className="form-input"
                    value={slot.appointment_date}
                    disabled={appointmentSaving}
                    onChange={(e) =>
                      updateSlot(
                        index,
                        "appointment_date",
                        e.target.value
                      )
                    }
                  />
                  <div className="grid sm:grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className="field-label">
                        Start Time
                      </label>
                      <input
                        type="time"
                        className="form-input"
                        disabled={appointmentSaving}
                        value={slot.start_time}
                        onChange={(e) =>
                          updateSlot(
                            index,
                            "start_time",
                            e.target.value
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="field-label">
                        End Time
                      </label>
                      <input
                        type="time"
                        className="form-input"
                        disabled={appointmentSaving}
                        value={slot.end_time}
                        onChange={(e) =>
                          updateSlot(
                            index,
                            "end_time",
                            e.target.value
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button
              className="flex gap-2 items-center text-sky-600 font-semibold mt-5"
              disabled={
                appointmentSaving ||
                slots.length >= 10
              }
              onClick={addSlot}
            >
              <Plus size={20} />
              Add Another Slot
            </button>
            <div className="flex flex-wrap gap-3 mt-6">
              <button
                className="primary-btn"
                disabled={appointmentSaving}
                onClick={submitSlots}
              >
                {appointmentSaving
                  ? "Sending..."
                  : "Send Available Slots"}
              </button>
              <button
                className="secondary-btn"
                disabled={appointmentSaving}
                onClick={() =>
                  setAppointmentRequest(null)
                }
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ======================================
          GENERATE INVOICE MODAL
      ====================================== */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-auto">
            <h2 className="text-xl font-bold mb-5">
              Generate Invoice
            </h2>
            {selected.services.map((service) => (
              <div
                key={service.service_id}
                className="mb-4"
              >
                <label className="field-label">
                  {service.service_name}
                </label>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Enter amount"
                  value={
                    amounts[service.service_id] ?? ""
                  }
                  disabled={saving}
                  onChange={(e) =>
                    setAmounts({
                      ...amounts,
                      [service.service_id]: e.target.value,
                    })
                  }
                />
              </div>
            ))}
            {/* Discount */}
            <div className="mb-5">
              <label className="field-label">
                Discount Amount (Optional)
              </label>
              <input
                className="form-input"
                type="number"
                min="0"
                max={subtotal / 100}
                step="0.01"
                placeholder="Enter discount amount"
                value={discount}
                disabled={saving}
                onChange={(e) =>
                  setDiscount(e.target.value)
                }
              />
              <p className="text-xs text-slate-500 mt-2">
                Leave empty if no discount is applicable.
              </p>
            </div>
            {/* Final Amount */}
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-5 space-y-3">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-green-700">
                <span>Discount</span>
                <span>
                  {discountAmount > 0
                    ? `- ${formatMoney(discountAmount)}`
                    : "No Discount"}
                </span>
              </div>
              <div className="flex justify-between border-t border-sky-200 pt-3 font-bold text-xl">
                <span>Final Total</span>
                <span className={
                  finalAmount < 0
                    ? "text-red-600"
                    : "text-sky-700"
                }>
                  {formatMoney(finalAmount)}
                </span>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                className="primary-btn"
                disabled={
                  saving ||
                  finalAmount < 0
                }
                onClick={generate}
              >
                {saving
                  ? "Generating..."
                  : "Generate Bill"}
              </button>
              <button
                className="secondary-btn"
                disabled={saving}
                onClick={() => setSelected(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
