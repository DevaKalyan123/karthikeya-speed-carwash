import { useEffect, useState } from "react";
import { AdminAPI, InvoiceAPI, PaymentAPI } from "../../services/api";
import type { PaymentMethod } from "../../services/api";
import { toast } from "react-toastify";
import axios from "axios";
import { RefreshCw, Trash2, CalendarDays, Receipt, CheckCircle2, Clock, IndianRupee, Banknote, Smartphone, CreditCard, Wallet } from "lucide-react";
import AdminPageHeader, { AdminMetric } from "./AdminPageHeader";
import ForwardBillDialog from "./ForwardBillDialog";
import AddBookingService from "./AddBookingService";
import { AdminBookingAPI } from "../../services/adminBookingAPI";
import { billingRevenueByMethodPaise, billingRevenuePaise, displayBillingDate, invoiceDate as billDate, isBillingDateInRange, istDate, parseBillingDate } from "./billingDates";
import type { BillingDateRange } from "./billingDates";

interface Bill {
  request_id: number;
  invoice_id: number;
  invoice_number: string;
  invoice_created_at: string | null;
  customer_name: string;
  car_number: string | null;
  subtotal: string;
  discount_amount: string;
  service_amount: string;
  tip_amount: string;
  total_amount: string;
  payment_status: string;
  requested_payment_method: string | null;
  payment_method: string | null;
  payment_requested_at: string | null;
  balance_amount: string;
  paid_amount: string;
  payments?: { payment_method: string; amount: string }[];
  transaction_id: string | null;
  services?: { service_id: number; service_name: string; amount: string | null }[];
}

const money = (value: string | number) => Number(value).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const discountText = (value: string) => Number(value) > 0 ? `- ${money(value)}` : "No Discount";
const labelMethod = (value: string | null) => value === "UPI" ? "PP" : value || "Not selected";
const errorMessage = (error: unknown, fallback: string) => axios.isAxiosError(error) ? error.response?.data?.message || fallback : fallback;
const toPaise = (value: string) => /^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 9999999999.99 ? Math.round(Number(value) * 100) : NaN;

const todayIST = (offset = 0) => istDate(new Date(Date.now() + offset * 86400000));
const displayDate = (date: string) => displayBillingDate(date) || "—";

function PaymentBreakdown({ totals, ready }: {
  totals: ReturnType<typeof billingRevenueByMethodPaise>;
  ready: boolean;
}) {
  const rows = [
    { label: "Cash Received", amount: totals.cash, icon: Banknote,
      surface: "border-emerald-200 bg-emerald-50", badge: "bg-emerald-100 text-emerald-800" },
    { label: "PhonePe / PP Received", amount: totals.phonePe, icon: Smartphone,
      surface: "border-violet-200 bg-violet-50", badge: "bg-violet-100 text-violet-800" },
    { label: "Razorpay Online", amount: totals.razorpay, icon: CreditCard,
      surface: "border-sky-200 bg-sky-50", badge: "bg-sky-100 text-sky-800" },
  ];
  if (ready && totals.other > 0) {
    rows.push({ label: "Other Payments", amount: totals.other, icon: Wallet,
      surface: "border-slate-200 bg-slate-50", badge: "bg-slate-200 text-slate-800" });
  }

  return (
    <dl className="mt-3 grid gap-2">
      {rows.map(({ label, amount, icon: Icon, surface, badge }) => (
        <div key={label} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 ${surface}`}>
          <dt className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-slate-800">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${badge}`}>
              <Icon size={17} aria-hidden="true" />
            </span>
            <span>{label}</span>
          </dt>
          <dd className="ml-auto text-base font-bold tabular-nums text-slate-950">
            {ready ? money(amount / 100) : "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function Billing() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [selected, setSelected] = useState<Bill | null>(null);
  const [forwarding, setForwarding] = useState<Bill | null>(null);
  const [amount, setAmount] = useState("");
  const [split, setSplit] = useState(false);
  const [cashAmount, setCashAmount] = useState("");
  const [phonePeAmount, setPhonePeAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [receivedConfirmed, setReceivedConfirmed] = useState(false);
  const [tip, setTip] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState("All");
  const [dateInputs, setDateInputs] = useState(() => {
    const today = displayBillingDate(todayIST());
    return { from: today, to: today };
  });
  const from = parseBillingDate(dateInputs.from);
  const to = parseBillingDate(dateInputs.to);
  const invalidDate = from === null || to === null;
  const range: BillingDateRange = { from: from ?? "", to: to ?? "" };
  const allDates = !invalidDate && !range.from && !range.to;
  const invalidRange = Boolean(range.from && range.to && range.from > range.to);
  const invalidFilter = invalidDate || invalidRange;

  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data } = await AdminAPI.getInvoices();
      setBills(data.data);
    } catch { setLoadError(true); toast.error("Unable to load bills"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const openPayment = (bill: Bill) => {
    setSelected(bill);
    setSplit(false);
    setCashAmount("");
    setPhonePeAmount("");
    setMethod(bill.requested_payment_method === "Cash" || bill.requested_payment_method === "UPI" ? bill.requested_payment_method : "");
    setAmount("");
    setTip(bill.tip_amount ?? "0.00");
    setReceivedConfirmed(false);
  };

  const tipValue = tip.trim() === "" ? 0 : toPaise(tip.trim());
  const serviceValue = selected ? toPaise(selected.service_amount) : 0;
  const paidValue = selected ? toPaise(selected.paid_amount || "0") : 0;
  const finalValue = serviceValue + tipValue;
  const balanceValue = finalValue - paidValue;
  const validTip = Number.isFinite(tipValue) && Number.isFinite(serviceValue) && Number.isFinite(paidValue) && finalValue <= 999999999999 && balanceValue > 0;

  const cash = toPaise(cashAmount);
  const phonePe = toPaise(phonePeAmount);
  const splitMatches = cash > 0 && phonePe > 0 && cash + phonePe === balanceValue;

  const addInvoiceService = async (serviceId: number) => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      const { data } = await AdminBookingAPI.addInvoiceService(selected.invoice_id, serviceId);
      const updated = data.data as Bill;
      setSelected(updated);
      setBills(previous => previous.map(bill => bill.invoice_id === updated.invoice_id ? updated : bill));
      setAmount("");
      setReceivedConfirmed(false);
    } finally {
      setSaving(false);
    }
  };

  const pay = async () => {
    if (!selected || saving) return;
    if (!split && method !== "Cash" && method !== "UPI") { toast.error("Invalid payment method"); return; }
    if (!receivedConfirmed) { toast.error("Confirm that payment has actually been received"); return; }
    if (split && !splitMatches) {
      toast.error("Cash and PhonePe must add up to the outstanding balance");
      return;
    }
    const received = split ? cash + phonePe : toPaise(amount);
    if (!validTip) { toast.error("Enter a valid optional tip"); return; }
    if (!Number.isFinite(received) || received <= 0 || received !== balanceValue) {
      toast.error(`Received amount must equal ${money(balanceValue / 100)}`);
      return;
    }
    setSaving(true);
    try {
      const paymentMethod = method === "UPI" ? "UPI" : "Cash";
      await PaymentAPI.pay(selected.invoice_id, {
        payment_method: paymentMethod,
        amount: (received / 100).toFixed(2),
        tip_amount: (tipValue / 100).toFixed(2),
        ...(split ? { cash_amount: (cash / 100).toFixed(2) } : {}),
      });
      toast.success("Payment confirmed and bill closed");
      setSelected(null);
      await load();
    } catch (error) { toast.error(errorMessage(error, "Payment could not be recorded")); }
    finally { setSaving(false); }
  };

  const reject = async () => {
    if (!selected || selected.payment_status !== "Awaiting Confirmation" || saving || !window.confirm("Reject this selection? The customer can select a payment method again.")) return;
    setSaving(true);
    try {
      await PaymentAPI.reject(selected.invoice_id);
      toast.success("Payment request rejected");
      setSelected(null);
      await load();
    } catch (error) { toast.error(errorMessage(error, "Unable to reject payment")); }
    finally { setSaving(false); }
  };

  const deleteBill = async (bill: Bill) => {
    if (saving || loading || loadError) return;
    if (!window.confirm(`Remove ${bill.invoice_number} from billing and revenue? Original financial records will be retained. This does not issue a refund.`)) return;
    setSaving(true);
    try {
      await AdminAPI.deleteInvoice(bill.invoice_id);
      setBills(previous => previous.filter(item => item.invoice_id !== bill.invoice_id));
      setSelected(null);
      toast.success("Bill removed. Dashboard revenue updated.");
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Unable to delete bill"));
      await load();
    } finally { setSaving(false); }
  };

  const deleteAll = async () => {
    if (saving || loading || loadError || !bills.length || !allDates || filter !== "All") return;
    const confirmation = window.prompt(`Remove ALL ${bills.length} generated bills, including bills outside the selected filter? Manual revenue and customer records will stay. No refunds are issued. Type DELETE ALL to confirm.`);
    if (confirmation !== "DELETE ALL") return;
    setSaving(true);
    try {
      const { data } = await AdminAPI.deleteAllInvoices(bills.map(bill => bill.invoice_id));
      setBills([]);
      setSelected(null);
      setFilter("All");
      toast.success(`${data.deleted_count} bills removed. Manual revenue preserved.`);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Unable to delete all bills"));
      await load();
    } finally { setSaving(false); }
  };

  const download = async (bill: Bill) => {
    try {
      const { data } = await InvoiceAPI.download(bill.invoice_id);
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${bill.invoice_number}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error("Download failed"); }
  };

  const datedBills = invalidFilter ? [] : bills.filter(bill => isBillingDateInRange(billDate(bill), range));
  const today = todayIST();
  const revenueReady = !loading && !loadError;
  const todayRevenue = revenueReady ? money(billingRevenuePaise(bills, { from: today, to: today }) / 100) : "—";
  const rangeRevenue = revenueReady && !invalidFilter ? money(billingRevenuePaise(bills, range) / 100) : "—";
  const rangeLabel = allDates ? "All dates"
    : range.from === range.to ? displayDate(range.from)
    : range.from && range.to ? `${displayDate(range.from)} – ${displayDate(range.to)}`
    : range.from ? `From ${displayDate(range.from)}` : `Through ${displayDate(range.to)}`;
  const todayByMethod = billingRevenueByMethodPaise(bills, { from: today, to: today });
  const rangeByMethod = billingRevenueByMethodPaise(datedBills, range);
  const datePresets = [
    { label: "Today", date: today },
    { label: "Yesterday", date: todayIST(-1) },
    { label: "All Bills", date: "" },
  ];
  const visible = datedBills.filter(bill => filter === "All" || bill.payment_status === filter);
  return <div className="ka-page ka-billing-page">
    {forwarding && <ForwardBillDialog invoiceId={forwarding.invoice_id}
      invoiceNumber={forwarding.invoice_number} onClose={() => setForwarding(null)} />}
    <AdminPageHeader title="Billing & Payments" subtitle="Review invoices, confirm received payments and download receipts." label="FINANCIAL OPERATIONS" icon={Receipt}><button className="ka-hero-secondary" onClick={load} disabled={loading || saving}><RefreshCw size={18} className={loading ? "ka-spin" : ""}/> Refresh</button><button className="ka-hero-danger" disabled={loading || saving || loadError || !bills.length || !allDates || filter !== "All"} onClick={deleteAll}><Trash2 size={18}/> Delete All Bills</button></AdminPageHeader>
    <div className="ka-metrics"><AdminMetric label="Invoices" value={loading || loadError || invalidFilter ? "—" : datedBills.length} icon={Receipt} detail="Selected invoice dates"/><AdminMetric label="Paid / Closed" value={loading || loadError || invalidFilter ? "—" : datedBills.filter(bill => bill.payment_status === "Paid").length} icon={CheckCircle2} tone="green" detail="Selected invoice dates"/><AdminMetric label="Outstanding Bills" value={loading || loadError || invalidFilter ? "—" : datedBills.filter(bill => bill.payment_status !== "Paid").length} icon={Clock} tone="amber" detail="Selected invoice dates"/></div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <AdminMetric label="Today’s Billing Revenue" value={todayRevenue} icon={IndianRupee} tone="green" detail={`Paid bills dated ${displayDate(today)} IST`}/>
        <PaymentBreakdown totals={todayByMethod} ready={revenueReady} />
      </div>
      <div>
        <AdminMetric label="Selected Period Revenue" value={rangeRevenue} icon={IndianRupee} tone="teal" detail={invalidFilter ? "Select a valid date range" : `Paid bills · ${rangeLabel} · IST`}/>
        <PaymentBreakdown totals={rangeByMethod} ready={revenueReady && !invalidFilter} />
      </div>
    </div>
    <p className="text-xs text-slate-500 mb-4">Deleting generated bills removes them from active billing and dashboard revenue. Manual revenue stays unchanged. Original payment records are retained; no refund is issued.</p>
    <div className="card mb-5 space-y-3">
      <div className="flex items-center gap-2 font-semibold">
        <CalendarDays size={20} className="text-sky-600"/> Billing Date Range (IST)
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="billing-from" className="field-label">From</label>
          <input id="billing-from" type="text" placeholder="DD-MM-YYYY" maxLength={10} className="form-input w-40" value={dateInputs.from} onChange={event => setDateInputs({ ...dateInputs, from: event.target.value })} disabled={saving} aria-invalid={from === null || invalidRange} aria-describedby="billing-date-format"/>
        </div>
        <div>
          <label htmlFor="billing-to" className="field-label">To</label>
          <input id="billing-to" type="text" placeholder="DD-MM-YYYY" maxLength={10} className="form-input w-40" value={dateInputs.to} onChange={event => setDateInputs({ ...dateInputs, to: event.target.value })} disabled={saving} aria-invalid={to === null || invalidRange} aria-describedby="billing-date-format"/>
        </div>
        <div className="flex flex-wrap gap-2">
          {datePresets.map(option => {
            const active = !invalidFilter && range.from === option.date && range.to === option.date;
            return <button key={option.label} type="button" disabled={saving} aria-pressed={active} className={`px-4 py-2 rounded-xl font-semibold text-sm ${active ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-700"}`} onClick={() => setDateInputs({ from: displayBillingDate(option.date), to: displayBillingDate(option.date) })}>{option.label}</button>;
          })}
        </div>
      </div>
      {invalidDate
        ? <p className="text-sm text-red-700" role="alert">Enter a valid date in DD-MM-YYYY format.</p>
        : invalidRange
        ? <p className="text-sm text-red-700" role="alert">From date must be on or before To date.</p>
        : <p className="text-sm text-slate-500">{rangeLabel}{!loading && !loadError ? ` · ${datedBills.length} invoices` : ""}</p>}
      <p id="billing-date-format" className="text-xs text-slate-500">DD-MM-YYYY. Revenue is counted on the original invoice date once the bill is paid.</p>
    </div>
    {!loading && !loadError && bills.some(bill => !billDate(bill)) && <p className="text-amber-700 text-sm mb-3">Some bills have no invoice date and can only be viewed under All Bills. Check that the backend returns invoice_created_at.</p>}
    <div className="flex flex-wrap gap-2 mb-5">{["All", "Unpaid", "Awaiting Confirmation", "Paid"].map(status => <button key={status} onClick={() => setFilter(status)} className={`px-4 py-2 rounded-xl font-semibold text-sm ${filter === status ? "bg-sky-600 text-white" : "bg-white border border-slate-200"}`}>{status === "Awaiting Confirmation" ? "Payment Requests" : status} ({datedBills.filter(b => status === "All" || b.payment_status === status).length})</button>)}</div>
    {(!allDates || filter !== "All") && <p className="text-xs text-slate-500 mb-3">Delete All Bills is available only with All Bills and All payment statuses selected.</p>}
    <div className="card overflow-x-auto">
      {loading ? <p>Loading invoices...</p> : loadError ? <p className="text-red-600">Unable to load invoices. Please refresh.</p> : <table className="data-table">
        <thead><tr><th>Invoice</th><th>Invoice Date</th><th>Vehicle Number</th><th>Customer</th><th>Subtotal</th><th>Discount</th><th>Service Amount</th><th>Tips</th><th>Final Amount</th><th>Payment Method</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{visible.map(bill => <tr key={bill.invoice_id}>
          <td>{bill.invoice_number}</td><td className="whitespace-nowrap">{displayDate(billDate(bill))}</td><td className="font-semibold whitespace-nowrap">{bill.car_number || "—"}</td><td>{bill.customer_name}</td><td>{money(bill.subtotal)}</td><td className="text-green-700 font-semibold">{discountText(bill.discount_amount)}</td><td>{money(bill.service_amount)}</td><td className="text-green-700 font-semibold">{money(bill.tip_amount)}</td><td className="font-bold text-sky-700">{money(bill.total_amount)}</td>
          <td>{bill.payment_status === "Paid" && Number(bill.total_amount) === 0 ? "No Payment Required" : labelMethod(bill.payment_method || bill.requested_payment_method)}</td>
          <td><span className={`px-3 py-1 rounded-full text-xs font-semibold ${bill.payment_status === "Paid" ? "bg-green-100 text-green-700" : bill.payment_status === "Awaiting Confirmation" ? "bg-orange-100 text-orange-700" : "bg-amber-100 text-amber-700"}`}>{bill.payment_status === "Paid" ? "Paid / Closed" : bill.payment_status}</span></td>
          <td><div className="flex gap-2 flex-wrap">{(bill.payment_status === "Awaiting Confirmation" || bill.payment_status === "Unpaid") && bill.requested_payment_method !== "Razorpay" && <button className="primary-btn" disabled={saving || loading || loadError} onClick={() => openPayment(bill)}>{bill.payment_status === "Unpaid" ? "Record Payment & Close" : "Verify & Close Bill"}</button>}{bill.payment_status === "Paid" && <><button className="secondary-btn" disabled={saving} onClick={() => download(bill)}>PDF</button><button type="button" className="secondary-btn" disabled={saving || loading || loadError} onClick={() => setForwarding(bill)}>Forward to Staff</button></>}<button className="text-red-600 border border-red-200 rounded-xl px-3 py-2 font-semibold flex items-center gap-1 hover:bg-red-50 disabled:opacity-50" disabled={saving || loading || loadError} onClick={() => deleteBill(bill)}><Trash2 size={16}/> Delete</button></div></td>
        </tr>)}</tbody>
      </table>}
      {!loading && !loadError && !visible.length && <p className="py-5">No bills available.</p>}
    </div>
    {selected && <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-auto" role="dialog" aria-modal="true" aria-label="Confirm payment">
        <h2 className="text-xl font-bold mb-2">Verify Payment & Close Bill</h2><p className="text-sm text-slate-500 mb-4">{selected.invoice_number} · {selected.car_number || "—"} · {selected.customer_name}</p>
        <div className="mb-4 space-y-2">
          <h3 className="font-semibold">Bill Services</h3>
          <ul className="space-y-1 text-sm">
            {selected.services?.map(service => (
              <li key={service.service_id} className="flex justify-between gap-4">
                <span>{service.service_name}</span>
                <span>{service.amount === null ? "—" : money(service.amount)}</span>
              </li>
            ))}
          </ul>
          {selected.payment_status === "Unpaid" && paidValue === 0 && (
            <AddBookingService
              key={selected.invoice_id}
              existingIds={selected.services?.map(service => service.service_id) ?? []}
              pricedOnly
              disabled={saving}
              onAdd={addInvoiceService}
            />
          )}
        </div>
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-3 mb-5"><div className="flex justify-between"><span>Subtotal</span><span>{money(selected.subtotal)}</span></div><div className="flex justify-between text-green-700"><span>Discount</span><span>{discountText(selected.discount_amount)}</span></div><div className="flex justify-between"><span>Service Amount</span><span>{money(selected.service_amount)}</span></div><div><label className="field-label" htmlFor="admin-tip">Tips received (Optional)</label><input id="admin-tip" inputMode="decimal" type="text" className="form-input bg-white" value={tip} placeholder="0.00" disabled={saving || paidValue > 0} onChange={e => { setTip(e.target.value); setAmount(""); setReceivedConfirmed(false); }}/><p className="text-xs text-slate-500 mt-1">Enter the final actual tip. Any customer-selected tip is prefilled.</p>{!validTip && <p className="text-xs text-red-600 mt-1">Enter a valid tip and outstanding amount.</p>}</div><div className="flex justify-between font-semibold"><span>Final Bill (Including Tips)</span><span>{validTip ? money(finalValue / 100) : "—"}</span></div><div className="flex justify-between border-t border-sky-200 pt-3 font-bold"><span>Outstanding Balance</span><span className="text-sky-700">{validTip ? money(balanceValue / 100) : "—"}</span></div></div>
        <label className="mb-3 flex items-center gap-2 rounded-xl bg-violet-50 p-3 font-semibold text-violet-900">
          <input type="checkbox" checked={split} disabled={saving}
            onChange={event => { setSplit(event.target.checked); setReceivedConfirmed(false); }} />
          Split payment (Cash + PhonePe)
        </label>
        {split ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field-label">Cash received (₹)
              <input className="form-input" inputMode="decimal" value={cashAmount} disabled={saving}
                onChange={event => { setCashAmount(event.target.value); setReceivedConfirmed(false); }} />
            </label>
            <label className="field-label">PhonePe received (₹)
              <input className="form-input" inputMode="decimal" value={phonePeAmount} disabled={saving}
                onChange={event => { setPhonePeAmount(event.target.value); setReceivedConfirmed(false); }} />
            </label>
            <p className="text-sm text-slate-600 sm:col-span-2">
              Both amounts must add up to {money(balanceValue / 100)}.
            </p>
          </div>
        ) : <>
        <label className="field-label" htmlFor="method">{selected.payment_status === "Awaiting Confirmation" ? "Customer Selected Method" : "Payment Method"}</label>{selected.payment_status === "Awaiting Confirmation" ? <input id="method" className="form-input bg-slate-50" value={labelMethod(selected.requested_payment_method)} readOnly /> : <select id="method" className="form-input" value={method} disabled={saving} onChange={e => { setMethod(e.target.value as PaymentMethod | ""); setReceivedConfirmed(false); }}><option value="">Select payment method</option><option value="Cash">Cash</option><option value="UPI">PP</option></select>}
        <label className="field-label mt-4" htmlFor="received">Received Amount (₹)</label><input id="received" className="form-input" type="number" min="0.01" step="0.01" placeholder="Enter actual received amount" value={amount} disabled={saving} onChange={e => setAmount(e.target.value)} />
        {method === "UPI" && <p className="mt-2 text-xs text-amber-700">PP is manually verified. Confirm only after checking that payment was received.</p>}
        </>}
        <label className="flex items-start gap-2 p-3 mt-4 rounded-xl bg-slate-50 text-sm"><input type="checkbox" className="accent-sky-600 mt-1" checked={receivedConfirmed} disabled={saving} onChange={e => setReceivedConfirmed(e.target.checked)}/><span>I have verified that the actual payment has been received.</span></label>
        <div className="flex flex-wrap gap-3 mt-6"><button disabled={saving || !validTip || !receivedConfirmed || (split ? !splitMatches : !method)} className="primary-btn" onClick={pay}>{saving ? "Saving..." : "Confirm & Close Bill"}</button><button disabled={saving} className="secondary-btn" onClick={() => setSelected(null)}>Cancel</button>{selected.payment_status === "Awaiting Confirmation" && <button disabled={saving} className="text-red-700 text-sm font-semibold" onClick={reject}>Reject Request</button>}</div>
      </div>
    </div>}
  </div>;
}
