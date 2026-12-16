export type BillingDateRange = { from: string; to: string };

type BillingRevenueRow = {
  invoice_created_at: string | null;
  payment_status: string;
  paid_amount: string;
};

const istFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function istDate(value: Date) {
  if (!Number.isFinite(value.getTime())) return "";
  const parts = istFormatter.formatToParts(value);
  const get = (type: string) => parts.find(part => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isBillingDateInRange(date: string, range: BillingDateRange) {
  if (!range.from && !range.to) return true;
  return Boolean(date && (!range.from || date >= range.from) && (!range.to || date <= range.to));
}

export function displayBillingDate(date: string) {
  return date ? date.split("-").reverse().join("-") : "";
}

export function parseBillingDate(value: string): string | null {
  const text = value.trim();
  if (!text) return "";
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  if (!match) return null;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const timestamp = new Date(`${iso}T00:00:00Z`);
  if (year === "0000" || !Number.isFinite(timestamp.getTime())) return null;
  return timestamp.toISOString().slice(0, 10) === iso ? iso : null;
}

export function invoiceDate(bill: { invoice_created_at: string | null }) {
  return bill.invoice_created_at ? istDate(new Date(bill.invoice_created_at)) : "";
}

export function billingRevenuePaise(bills: BillingRevenueRow[], range: BillingDateRange) {
  return bills.reduce((sum, bill) => {
    if (bill.payment_status !== "Paid" || !isBillingDateInRange(invoiceDate(bill), range)) return sum;
    return sum + Math.round(Number(bill.paid_amount) * 100);
  }, 0);
}
