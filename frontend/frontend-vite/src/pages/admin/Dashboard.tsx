import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Users, Car, Clock, IndianRupee, Receipt, Banknote, Smartphone, CheckCircle2, RefreshCw, ArrowUpRight, CalendarDays, BarChart3, Sparkles, Wallet, AlertCircle, Camera } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { DashboardAPI } from "../../services/api";
import "./Dashboard.css";
import PaymentQRCode from "../../components/PaymentQRCode";

type Period = "daily" | "weekly" | "monthly";
interface PeriodSummary { customers: number; revenue: string; tips: string; service_revenue: string; manual_revenue: string; }
interface Summary {
  total_customers: number; total_requests: number; pending_requests: number; billed_requests: number;
  total_revenue: string; total_tips: string; total_service_revenue: string; total_manual_revenue: string; total_manual_visits: number;
  paid_invoices: number; unpaid_invoices: number; awaiting_payment_selection: number; pending_payment_requests: number;
  pending_cash_payments: number; pending_upi_payments: number;
  daily: PeriodSummary; weekly: PeriodSummary; monthly: PeriodSummary;
}
interface ChartItem { name: string; value: number; }
interface Charts { services: ChartItem[]; request_status: ChartItem[]; payment_status: ChartItem[]; payment_methods: ChartItem[]; }
type Metric = { title: string; value?: string | number; icon: LucideIcon; tone: string; detail: string; currency?: boolean; to?: string };
const periods: Period[] = ["daily", "weekly", "monthly"];
const colors = ["#0284c7", "#14b8a6", "#8b5cf6", "#f59e0b", "#f43f5e", "#6366f1", "#64748b"];
const statusColors: Record<string, string> = { Paid: "#16a34a", Unpaid: "#f59e0b", "Awaiting Confirmation": "#f97316", Pending: "#f59e0b", Billed: "#0284c7", Cancelled: "#ef4444", "Bill Deleted": "#64748b", Cash: "#16a34a", PP: "#6366f1" };
const money = (value: number | string) => Number(value).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const count = (value: number) => Math.round(value).toLocaleString("en-IN");
const displayName = (name: string) => name === "UPI" ? "PP" : name;
const stagger = (index: number) => ({ "--kd-delay": `${Math.min(index, 7) * 55}ms` } as CSSProperties);

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

function AnimatedValue({ value, currency = false, reduced }: { value?: string | number; currency?: boolean; reduced: boolean }) {
  const target = value == null ? NaN : Number(value);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(target)) return;
    if (reduced) { setShown(target); return; }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / 650, 1);
      setShown(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);
  if (!Number.isFinite(target)) return <span>—</span>;
  return <span aria-label={currency ? money(target) : count(target)}>{currency ? money(reduced ? target : shown) : count(reduced ? target : shown)}</span>;
}

function MetricCard({ metric, index, reduced, compact = false }: { metric: Metric; index: number; reduced: boolean; compact?: boolean }) {
  const { title, value, icon: IconView, detail, currency, tone, to } = metric;
  const className = `kd-metric kd-tone-${tone} kd-enter ${compact ? "kd-compact" : ""}`;
  const contents = <><div className="kd-icon"><IconView size={22}/></div><div className="kd-metric-copy"><p>{title}</p><strong><AnimatedValue value={value} currency={currency} reduced={reduced}/></strong><small>{detail}</small></div>{to && <ArrowUpRight size={16} className="kd-metric-arrow"/>}</>;
  return to ? <Link to={to} className={className} style={stagger(index)}>{contents}</Link> : <div className={className} style={stagger(index)}>{contents}</div>;
}

function DonutCard({ title, description, data, currency = false, semantic = false, loading, error, reduced }: { title: string; description: string; data: ChartItem[]; currency?: boolean; semantic?: boolean; loading: boolean; error: boolean; reduced: boolean }) {
  const rows = data.filter(item => Number.isFinite(Number(item.value)) && Number(item.value) > 0).map((item, index) => ({ ...item, name: displayName(item.name), value: Number(item.value), color: semantic ? statusColors[displayName(item.name)] || colors[index % colors.length] : colors[index % colors.length] }));
  const total = rows.reduce((sum, item) => sum + item.value, 0);
  return <article className="kd-chart-card kd-enter"><header><h3>{title}</h3><p>{description}</p></header>
    {loading ? <div className="kd-chart-empty" aria-label="Loading analytics"><div className="kd-skeleton-ring"/><span>Loading analytics…</span></div> : error ? <div className="kd-chart-empty"><AlertCircle size={30}/><span>Unable to load analytics. Refresh to retry.</span></div> : !rows.length ? <div className="kd-chart-empty"><BarChart3 size={34}/><span>No data available for this period</span></div> : <div className="kd-chart-content">
      <div className="kd-donut"><ResponsiveContainer width="100%" height={220}><PieChart><Pie data={rows} dataKey="value" nameKey="name" innerRadius="61%" outerRadius="90%" paddingAngle={rows.length > 1 ? 3 : 0} cornerRadius={4} stroke="none" isAnimationActive={!reduced} animationDuration={750}>{rows.map((row, index) => <Cell key={`${row.name}-${index}`} fill={row.color}/>)}</Pie><Tooltip formatter={value => currency ? money(Number(value)) : count(Number(value))}/></PieChart></ResponsiveContainer><div className="kd-donut-center"><small>{currency ? "Total revenue" : "Total"}</small><strong>{currency ? money(total) : count(total)}</strong></div></div>
      <div className="kd-chart-legend">{rows.map((row, i) => <div key={`${row.name}-${i}`} className="kd-legend-row"><span className="kd-dot" style={{ background: row.color }}/><span className="kd-legend-name" title={row.name}>{row.name}</span><strong>{currency ? money(row.value) : count(row.value)}</strong></div>)}</div>
    </div>}
  </article>;
}

export default function Dashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [charts, setCharts] = useState<Charts | null>(null);
  const [period, setPeriod] = useState<Period>("daily");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(false);
  const [chartsLoading, setChartsLoading] = useState(true);
  const [chartError, setChartError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const reduced = useReducedMotion();
  const [backgroundPaused, setBackgroundPaused] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setSummaryError(false);
    DashboardAPI.getSummary().then(({ data }) => { if (active) { setSummary(data.data); setLastUpdated(new Date()); } }).catch(() => { if (active) { setSummaryError(true); toast.error("Unable to load summary"); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);
  useEffect(() => {
    let active = true;
    setCharts(null); setChartsLoading(true); setChartError(false);
    DashboardAPI.getCharts(period).then(({ data }) => { if (active) setCharts(data); }).catch(() => { if (active) { setChartError(true); toast.error("Unable to load charts"); } }).finally(() => { if (active) setChartsLoading(false); });
    return () => { active = false; };
  }, [period, refresh]);
  const cards: Metric[] = [
    { title: "Total Customers", value: summary?.total_customers, icon: Users, tone: "blue", detail: "Customer records", to: "/admin/customers" },
    { title: "Total Requests", value: summary?.total_requests, icon: Car, tone: "violet", detail: "Service bookings", to: "/admin/requests" },
    { title: "Pending Requests", value: summary?.pending_requests, icon: Clock, tone: "amber", detail: "Awaiting service or billing", to: "/admin/requests?status=pending" },
    { title: "Total Revenue", value: summary?.total_revenue, icon: IndianRupee, tone: "green", detail: "Includes tips and manual revenue", currency: true, to: "/admin/billing" },
    { title: "Service Revenue", value: summary?.total_service_revenue, icon: Wallet, tone: "teal", detail: "Revenue excluding tips", currency: true },
    { title: "Total Tips Received", value: summary?.total_tips, icon: Sparkles, tone: "pink", detail: "Included in total revenue", currency: true },
    { title: "Manual Revenue", value: summary?.total_manual_revenue, icon: Banknote, tone: "blue", detail: "Included in total revenue", currency: true },
    { title: "Manual Service Visits", value: summary?.total_manual_visits, icon: Car, tone: "slate", detail: "Admin-recorded visits" },
  ];
  const paymentCards: Metric[] = [
    { title: "Outstanding Bills", value: summary?.unpaid_invoices, icon: Receipt, tone: "amber", detail: "Open invoices" },
    { title: "Waiting for Selection", value: summary?.awaiting_payment_selection, icon: Clock, tone: "slate", detail: "Customer choice pending" },
    { title: "Payment Requests", value: summary?.pending_payment_requests, icon: Receipt, tone: "blue", detail: "Awaiting confirmation" },
    { title: "Pending Cash", value: summary?.pending_cash_payments, icon: Banknote, tone: "teal", detail: "Cash payment requests" },
    { title: "Pending PP", value: summary?.pending_upi_payments, icon: Smartphone, tone: "violet", detail: "PhonePe payment requests" },
    { title: "Closed Bills", value: summary?.paid_invoices, icon: CheckCircle2, tone: "green", detail: "Paid invoices" },
  ];
  const chartCards = [
    { title: "Popular Services", description: "Service selections for the period", data: charts?.services || [] },
    { title: "Request Status", description: "Booking status breakdown", data: charts?.request_status || [], semantic: true },
    { title: "Payment Status", description: "Invoice status breakdown", data: charts?.payment_status || [], semantic: true },
    { title: "Revenue by Payment Method", description: "Confirmed payments and manual revenue", data: charts?.payment_methods || [], currency: true, semantic: true },
  ];
  const date = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  return <div className="kd-dashboard">
    <section className="kd-hero kd-enter" data-motion={backgroundPaused ? "paused" : "playing"}><div className="kd-hero-motion" aria-hidden="true"/><div className="kd-hero-content"><div className="kd-eyebrow"><span><Sparkles size={14}/> BUSINESS OVERVIEW</span><span><CalendarDays size={15}/> {date}</span></div><h1>Dashboard Overview</h1><p>Manage your car wash operations, payments and business performance in one place.</p><div className="kd-hero-actions"><Link to="/admin/book" className="kd-hero-primary"><Car size={18}/> New Service Request <ArrowUpRight size={16}/></Link><Link to="/admin/billing" className="kd-hero-secondary"><Receipt size={18}/> Manage Billing</Link><Link to="/admin/gallery" className="kd-hero-secondary"><Camera size={18}/> Manage Gallery</Link><PaymentQRCode compact /></div></div><div className="kd-hero-aside"><div className="kd-live"><span/> {loading ? "Refreshing" : summaryError ? "Update failed" : "Dashboard summary"}</div><span className="kd-hero-caption">Today's revenue</span><strong><AnimatedValue value={summary?.daily?.revenue} currency reduced={reduced}/></strong><small>Confirmed revenue · IST</small><button type="button" className="kd-hero-refresh" onClick={() => setRefresh(v => v + 1)} disabled={loading || chartsLoading}><RefreshCw size={16} className={loading || chartsLoading ? "kd-spin" : ""}/>{loading || chartsLoading ? "Refreshing…" : "Refresh dashboard"}</button>{lastUpdated && <small>Updated {lastUpdated.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST</small>}{!reduced && <button type="button" className="kd-motion-toggle" onClick={() => setBackgroundPaused(v => !v)}>{backgroundPaused ? "Resume background animation" : "Pause background animation"}</button>}</div></section>
    {summaryError && <div className="kd-error"><AlertCircle size={18}/> {summary ? "Could not refresh summary. Showing the last successful data." : "Unable to load dashboard summary."}<button onClick={() => setRefresh(v => v + 1)}>Retry</button></div>}
    <section className="kd-section"><div className="kd-section-heading"><div><span className="kd-kicker">BUSINESS METRICS</span><h2>At a glance</h2></div><span className="kd-section-tag">Overall totals</span></div><div className="kd-metrics">{cards.map((metric, index) => <MetricCard key={metric.title} metric={metric} index={index} reduced={reduced}/>)}</div></section>
    <section className="kd-section"><div className="kd-section-heading"><div><span className="kd-kicker">FINANCE</span><h2>Payment Overview</h2></div><Link to="/admin/billing" className="kd-section-link">Manage Payments <ArrowUpRight size={16}/></Link></div><div className="kd-payment-grid">{paymentCards.map((metric, index) => <MetricCard key={metric.title} metric={metric} index={index} reduced={reduced} compact/>)}</div><p className="kd-note">Revenue includes confirmed invoice payments and admin-recorded received amounts. Manual revenue and tips are already included in the total. Manual entries use their service date.</p></section>
    <section className="kd-section"><div className="kd-section-heading"><div><span className="kd-kicker">BUSINESS PERFORMANCE</span><h2>Revenue by period</h2></div><span className="kd-section-tag">Indian Standard Time</span></div><div className="kd-period-grid">{periods.map((item, index) => { const result = summary?.[item]; return <article key={item} className={`kd-period kd-period-${item} kd-enter`} style={stagger(index)}><header><div className="kd-period-icon"><CalendarDays size={20}/></div><h3>{item[0].toUpperCase() + item.slice(1)} Performance</h3></header><div className="kd-period-total"><span>Total revenue</span><strong><AnimatedValue value={result?.revenue} currency reduced={reduced}/></strong><small><Users size={15}/> {result?.customers ?? "—"} customers</small></div><div className="kd-period-details"><p><span>Service revenue</span><strong>{result ? money(result.service_revenue) : "—"}</strong></p><p><span>Manual revenue (included)</span><strong>{result ? money(result.manual_revenue) : "—"}</strong></p><p><span>Tips received</span><strong className="kd-green">{result ? money(result.tips) : "—"}</strong></p></div></article>; })}</div></section>
    <section className="kd-section"><div className="kd-section-heading"><div><span className="kd-kicker">INSIGHTS</span><h2>Analytics</h2></div><div className="kd-tabs" aria-label="Analytics period">{periods.map(item => <button key={item} type="button" aria-pressed={period === item} className={period === item ? "active" : ""} onClick={() => setPeriod(item)}>{item}</button>)}</div></div><div className="kd-chart-grid">{chartCards.map(card => <DonutCard key={card.title} {...card} loading={chartsLoading} error={chartError} reduced={reduced}/>)}</div></section>
  </div>;
}
