import { useEffect, useState } from "react";
import { Download, RefreshCw, CheckCircle2, Receipt, Car, Trash2 } from "lucide-react";
import axios from "axios";
import { loadCheckout } from "./razorpayCheckout";
import type { CheckoutOrder } from "./razorpayCheckout";
import { toast } from "react-toastify";
import api, { InvoiceAPI } from "../../services/api";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import "./PortalServicePages.css";

interface Invoice {
  invoice_id: number;
  invoice_number: string;
  car_name: string;
  car_make?: string;
  customer_name?: string;
  mobile?: string;
  car_number: string;
  subtotal: string;
  discount_amount: string;
  service_amount: string;
  tip_amount: string;
  total_amount: string;
  payment_status: string;
  online_payment_available?: boolean;
  online_payment_started?: boolean;
  payment_method: string;
  transaction_id: string | null;
  paid_at: string | null;
  created_at: string;
  services: { service_name: string; amount: string | null }[];
}

const money = (value: string | null) => value == null ? "—" : Number(value).toLocaleString("en-IN", { style: "currency", currency: "INR" });

export default function MyBills() {
  const { user } = useAuth();
  const isStaff = user?.role === "management";
  const base = isStaff ? "/management" : "/customer";
  const [bills, setBills] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [paying, setPaying] = useState<number | null>(null);
  const busy = loading || downloading !== null || deleting || paying !== null;

  async function deleteForwardedBill(bill?: Invoice) {
    if (!isStaff || busy) return;
    const message = bill
      ? `Remove bill ${bill.invoice_number} from your forwarded bills?`
      : "Remove all forwarded bills from your list?";
    if (!window.confirm(message)) return;

    setDeleting(true);
    try {
      const path = bill ? `/invoices/forwarded/${bill.invoice_id}` : "/invoices/forwarded";
      await api.delete(path);
      await load();
      toast.success(bill ? "Forwarded bill removed" : "Forwarded bills removed");
    } catch {
      toast.error("Unable to remove forwarded bills");
    } finally {
      setDeleting(false);
    }
  }

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const { data } = await InvoiceAPI.getMyInvoices();
      setBills((data.data as Invoice[]).filter(bill => bill.payment_status === "Paid" || (!isStaff && (bill.online_payment_available || bill.online_payment_started))));
    } catch {
      setError(true);
      toast.error("Unable to load bills");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  async function payOnline(bill: Invoice) {
    if (isStaff || busy || !bill.online_payment_available) return;
    setPaying(bill.invoice_id);
    const endpoint = `/payments/razorpay/${bill.invoice_id}`;
    try {
      const Checkout = await loadCheckout();
      const { data } = await api.post<CheckoutOrder | { payment_status: "Paid" }>(`${endpoint}/order`);
      if ("payment_status" in data) {
        await load();
        toast.success("Payment confirmed");
        setPaying(null);
        return;
      }
      let verifying = false;
      const checkout = new Checkout({
        key: data.key_id,
        order_id: data.order_id,
        amount: data.amount,
        currency: data.currency,
        name: "Karthikeya Speed Car Wash",
        description: bill.invoice_number,
        handler: async (result) => {
          verifying = true;
          try {
            await api.post(`${endpoint}/verify`, result);
            toast.success("Payment confirmed");
          } catch (error) {
            toast.info(axios.isAxiosError(error) ? error.response?.data?.message || "Payment verification pending. Use Resume / Check Payment." : "Payment verification pending.");
          } finally {
            await load();
            setPaying(null);
          }
        },
        modal: {
          ondismiss: () => {
            if (verifying) return;
            void load().finally(() => setPaying(null));
          },
        },
      });
      checkout.open();
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Unable to start checkout" : "Unable to open checkout");
      await load();
      setPaying(null);
    }
  }

  const download = async (bill: Invoice) => {
    if (downloading !== null) return;
    setDownloading(bill.invoice_id);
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
    } catch { toast.error("PDF download failed"); }
    finally { setDownloading(null); }
  };

  return <div className="ksp-page">
    <header className="ksp-hero"><div className="ksp-hero-content"><span className="ksp-kicker"><Receipt size={15}/>{isStaff ? "BILL SHARING" : "PAYMENT RECORDS"}</span><h1>{isStaff ? "Forwarded Bills" : "My Bills"}</h1><p>{isStaff ? "Download a forwarded bill to share it with the customer." : "Pay eligible invoices online and download completed bills."}</p></div><button className="ksp-hero-button" disabled={busy} onClick={load}><RefreshCw size={18} className={loading ? "ksp-spin" : ""}/> Refresh</button></header>
    {isStaff && !loading && !error && bills.length > 0 && (
      <div className="flex justify-end">
        <button type="button" disabled={busy} onClick={() => deleteForwardedBill()}
          className="secondary-btn inline-flex items-center gap-2 text-red-700">
          <Trash2 size={18} /> Delete All
        </button>
      </div>
    )}
    {loading && <div className="ksp-empty"><RefreshCw size={25} className="ksp-spin"/><p>Loading bills...</p></div>}
    {!loading && error && <p className="ksp-error">Unable to load bills. Please refresh.</p>}
    <div className="ksp-card-grid">
      {bills.map(bill => <div key={bill.invoice_id} className="ksp-record" data-state={bill.payment_status}>
        <div className="ksp-record-header"><div className="ksp-record-title"><span className="ksp-icon"><Receipt size={24}/></span><div><small>INVOICE</small><h2>{bill.invoice_number}</h2></div></div>{bill.payment_status === "Paid" ? (
          <span className="bg-green-100 text-green-700 rounded-full px-3 py-1 text-xs font-semibold flex gap-1 items-center"><CheckCircle2 size={14}/> Paid / Closed</span>
        ) : (
          <span className="bg-amber-100 text-amber-800 rounded-full px-3 py-1 text-xs font-semibold">
            {bill.online_payment_started ? "Online payment pending" : "Ready for online payment"}
          </span>
        )}</div>
        {isStaff ? (
          <><p className="mt-4 font-semibold">{bill.customer_name}</p><p className="text-slate-500">{bill.car_number}</p></>
        ) : <>
        <p className="mt-4 font-semibold">{bill.car_make || bill.car_name}</p><p className="text-slate-500">{bill.car_number}</p>
        {bill.customer_name && <p className="text-sm text-slate-600 mt-2">{bill.customer_name} {bill.mobile ? `· ${bill.mobile}` : ""}</p>}
        <div className="ksp-service-list space-y-2"><h3 className="ksp-section-label"><Car size={15}/> SERVICES</h3>
          {bill.services?.map((service, index) => <div key={index} className="flex justify-between gap-2 text-sm"><span>{service.service_name}</span><span>{money(service.amount)}</span></div>)}
        </div>
        <div className="ksp-price-panel mt-4 space-y-3">
          <div className="flex justify-between"><span>Subtotal</span><span>{money(bill.subtotal)}</span></div>
          <div className="flex justify-between text-green-700"><span>Discount</span><span>{Number(bill.discount_amount) > 0 ? `- ${money(bill.discount_amount)}` : "No Discount"}</span></div>
          <div className="flex justify-between"><span>Service Amount</span><span>{money(bill.service_amount)}</span></div>
          <div className="flex justify-between text-green-700"><span>Tips</span><span>{money(bill.tip_amount)}</span></div>
          <div className="flex justify-between font-bold text-xl border-t border-sky-200 pt-3"><span>{bill.payment_status === "Paid" ? "Final Paid Amount" : "Invoice Total"}</span><span className="text-sky-700">{money(bill.total_amount)}</span></div>
        </div>
        <div className="text-sm space-y-2 mt-4 text-slate-600"><p>Payment Method: {bill.payment_method === "UPI" ? "PP" : bill.payment_method || "—"}</p>{bill.transaction_id && <p>Transaction ID: {bill.transaction_id}</p>}{bill.paid_at && <p>Paid on: {new Date(bill.paid_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>}</div>
        </>}
        <div className="mt-5 flex flex-wrap gap-2">
          {bill.payment_status === "Paid" && (
        <button onClick={() => download(bill)} disabled={busy} className="primary-btn flex items-center gap-2"><Download size={18} /> {downloading === bill.invoice_id ? "Downloading..." : "Download Bill"}</button>
          )}
          {!isStaff && bill.payment_status !== "Paid" && bill.online_payment_available && (
            <button type="button" className="primary-btn" disabled={busy} onClick={() => void payOnline(bill)}>
              {paying === bill.invoice_id ? "Checking payment…" : bill.online_payment_started ? "Resume / Check Payment" : "Pay Online (Test)"}
            </button>
          )}
          {isStaff && (
            <button type="button" disabled={busy} onClick={() => deleteForwardedBill(bill)}
              className="secondary-btn inline-flex items-center gap-2 text-red-700">
              <Trash2 size={18} /> Delete Bill
            </button>
          )}
        </div>
      </div>)}
    </div>
    {!loading && !error && !bills.length && <div className="ksp-empty"><Receipt size={44}/><h3>{isStaff ? "No forwarded bills yet" : "No invoices available yet"}</h3><p>{isStaff ? "Bills sent to you by an admin will appear here." : "Eligible invoices appear here once the admin generates them."}</p><Link className="ksp-empty-link" to={`${base}/requests`}>View My Requests</Link></div>}
  </div>;
}
