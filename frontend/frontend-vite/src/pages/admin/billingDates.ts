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
  return [get("year"), get("month"), get("day")].join("-");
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
  const iso = [year, month, day].join("-");
  const timestamp = new Date(iso + "T00:00:00Z");
  if (year === "0000" || !Number.isFinite(timestamp.getTime())) return null;
  return timestamp.toISOString().slice(0, 10) === iso ? iso : null;
}

export function invoiceDate(bill: { invoice_created_at: string | null }) {
  return bill.invoice_created_at ? istDate(new Date(bill.invoice_created_at)) : "";
}

function paidPaise(bill: BillingRevenueRow, range: BillingDateRange) {
  if (bill.payment_status !== "Paid" || !isBillingDateInRange(invoiceDate(bill), range)) return 0;
  const amount = Math.round(Number(bill.paid_amount) * 100);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function billingRevenuePaise(bills: BillingRevenueRow[], range: BillingDateRange) {
  return bills.reduce((sum, bill) => sum + paidPaise(bill, range), 0);
}

export function billingRevenueByMethodPaise(
  bills: (BillingRevenueRow & { payment_method: string | null; payments?: { payment_method: string; amount: string }[] })[],
  range: BillingDateRange,
) {
  const totals = { cash: 0, phonePe: 0, razorpay: 0, other: 0 };

  for (const bill of bills) {
    const amount = paidPaise(bill, range);
    if (!amount) continue;

    const entries = bill.payments?.length
      ? bill.payments
      : [{ payment_method: bill.payment_method, amount: bill.paid_amount }];
    for (const entry of entries) {
      const entryPaise = Math.round(Number(entry.amount) * 100);
      if (!Number.isFinite(entryPaise) || entryPaise <= 0) continue;
      switch (entry.payment_method?.trim().toLowerCase()) {
        case "cash":
          totals.cash += entryPaise;
          break;
        case "upi":
        case "pp":
        case "phonepe":
          totals.phonePe += entryPaise;
          break;
        case "razorpay":
          totals.razorpay += entryPaise;
          break;
        default:
          totals.other += entryPaise;
      }
    }
  }

  return totals;
}
