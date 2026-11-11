// Pure aggregation for the event hub (Overview + Accounts tabs).
import { attendedMinutes, decimalHours } from "./attendance-status";
export type ReportRow = {
  name: string; mobile: string; email: string | null; certificateId: string;
  category: string | null; role: string; spot: boolean;
  paymentStatus: string | null; paymentMode: string | null;
  feeDue: number; amountPaid: number; collectedBy: string | null; paidAt: string | null; reference: string | null;
  checkedIn: boolean; checkedInAt: string | null; checkedOutAt: string | null; registeredAt: string; certificateIssued: boolean;
};

export type Bucket = { key: string; count: number; amount: number };

const add = (m: Map<string, Bucket>, key: string, amount: number) => {
  const b = m.get(key) ?? { key, count: 0, amount: 0 }; b.count += 1; b.amount += amount; m.set(key, b);
};

export function summarize(rows: ReportRow[]) {
  const isPaid = (r: ReportRow) => r.paymentStatus === "paid";
  const isExempt = (r: ReportRow) => r.paymentStatus === "exempt";
  const isPending = (r: ReportRow) => r.paymentStatus === "pending" && r.feeDue > 0;
  const collected = rows.filter(isPaid).reduce((s, r) => s + r.amountPaid, 0);
  const pendingAmount = rows.filter(isPending).reduce((s, r) => s + r.feeDue, 0);
  const byMode = new Map<string, Bucket>(); const byCategory = new Map<string, Bucket>();
  const byCollector = new Map<string, Bucket>(); const byDay = new Map<string, Bucket>(); const byRole = new Map<string, Bucket>();
  const catStatus = new Map<string, { key: string; total: number; paid: number; pending: number; exempt: number; collected: number; due: number }>();
  for (const r of rows) {
    const cat = r.category || "General";
    const cs = catStatus.get(cat) ?? { key: cat, total: 0, paid: 0, pending: 0, exempt: 0, collected: 0, due: 0 };
    cs.total += 1;
    if (isPaid(r)) { cs.paid += 1; cs.collected += r.amountPaid; add(byMode, r.paymentMode || "online", r.amountPaid); if (r.collectedBy) add(byCollector, r.collectedBy, r.amountPaid); }
    else if (isExempt(r)) cs.exempt += 1;
    else if (isPending(r)) { cs.pending += 1; cs.due += r.feeDue; }
    catStatus.set(cat, cs);
    add(byCategory, cat, 0);
    add(byRole, r.role || "participant", 0);
    add(byDay, r.registeredAt.slice(0, 10), 0);
  }
  return {
    registered: rows.length,
    checkedIn: rows.filter((r) => r.checkedIn).length,
    spot: rows.filter((r) => r.spot).length,
    certificates: rows.filter((r) => r.certificateIssued).length,
    paidCount: rows.filter(isPaid).length,
    exemptCount: rows.filter(isExempt).length,
    pendingCount: rows.filter(isPending).length,
    collected, pendingAmount, expected: collected + pendingAmount,
    byMode: [...byMode.values()].sort((a, b) => b.amount - a.amount),
    byCollector: [...byCollector.values()].sort((a, b) => b.amount - a.amount),
    byCategory: [...byCategory.values()].sort((a, b) => b.count - a.count),
    byRole: [...byRole.values()].sort((a, b) => b.count - a.count),
    byDay: [...byDay.values()].sort((a, b) => a.key.localeCompare(b.key)),
    categoryStatus: [...catStatus.values()].sort((a, b) => b.total - a.total),
  };
}

const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function toCsv(rows: ReportRow[], collectorName: (id: string | null) => string) {
  const head = ["Name", "Mobile", "Email", "Registration ID", "Fee category", "Role", "Spot entry", "Fee status", "Payment mode", "Fee due (INR)", "Amount paid (INR)", "Collected by", "Paid at", "Reference", "Attended", "Check-in time", "Check-out time", "Hours attended", "Registered at", "Certificate issued"];
  const lines = rows.map((r) => { const m = r.checkedIn ? attendedMinutes(r.checkedInAt, r.checkedOutAt) : null; return [r.name, r.mobile, r.email, r.certificateId, r.category ?? "General", r.role, r.spot ? "Yes" : "No", r.paymentStatus ?? "not_required", r.paymentMode, r.feeDue, r.amountPaid, collectorName(r.collectedBy), r.paidAt, r.reference, r.checkedIn ? "Yes" : "No", r.checkedInAt, m === null ? "" : r.checkedOutAt, m === null ? "" : decimalHours(m), r.registeredAt, r.certificateIssued ? "Yes" : "No"].map(esc).join(","); });
  return "\uFEFF" + [head.join(","), ...lines].join("\n");
}
