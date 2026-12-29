// Pure money rules for one event, shared by the Finance tab, the printed report, the CSV and the server.
export type MoneyKind = "income" | "expense";
export type MoneyEntry = {
  id: string; kind: MoneyKind; category: string; title: string; amount: number; date: string;
  party: string; handledBy: string; mode: string; hasBill: boolean;
};

export const EXPENSE_CATEGORIES = {
  venue: "Venue", food: "Food and refreshments", equipment: "Stage, sound and equipment", printing: "Printing and banners",
  decor: "Decoration", prizes: "Prizes and gifts", speakers: "Guests and speakers", travel: "Travel and stay",
  marketing: "Promotion", utsara: "Utsara pass or credits", other: "Other",
} as const;
export const INCOME_CATEGORIES = {
  sponsorship: "Sponsorship", grant: "College or department grant", stalls: "Stalls", donation: "Donation", other: "Other",
} as const;
export const MONEY_MODES = { upi: "UPI", cash: "Cash", bank: "Bank transfer", card: "Card", cheque: "Cheque" } as const;

export const categoriesFor = (kind: MoneyKind): Record<string, string> => kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
export const categoryLabel = (kind: MoneyKind, category: string) => categoriesFor(kind)[category] ?? "Other";
export const modeLabel = (mode: string) => (MONEY_MODES as Record<string, string>)[mode] ?? mode;

/** Only people who run the organization's events may see or change its money; volunteers may not. */
export function canManageMoney(roles: { role: string; organization_id: string | null }[], organizationId: string) {
  return roles.some((r) => r.role === "platform_admin" || ((r.role === "org_admin" || r.role === "event_manager") && r.organization_id === organizationId));
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const total = (list: { amount: number }[]) => r2(list.reduce((s, x) => s + x.amount, 0));

function byCategory(kind: MoneyKind, entries: MoneyEntry[]) {
  const m = new Map<string, { key: string; label: string; count: number; amount: number }>();
  for (const e of entries) {
    const key = e.category in categoriesFor(kind) ? e.category : "other";
    const row = m.get(key) ?? { key, label: categoryLabel(kind, key), count: 0, amount: 0 };
    row.count += 1; row.amount = r2(row.amount + e.amount); m.set(key, row);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount);
}

/** Money in, money out and what is left. Credits are not here: they were paid for when the wallet was recharged. */
export function financeSummary(input: { feesOnline: number; feesOffline: number; paymentCharges: number; entries: MoneyEntry[] }) {
  const income = input.entries.filter((e) => e.kind === "income"), expenses = input.entries.filter((e) => e.kind === "expense");
  const fees = r2(input.feesOnline + input.feesOffline), otherIncome = total(income), spent = total(expenses), paymentCharges = r2(input.paymentCharges);
  const moneyIn = r2(fees + otherIncome), moneyOut = r2(spent + paymentCharges);
  return {
    feesOnline: r2(input.feesOnline), feesOffline: r2(input.feesOffline), fees, otherIncome, moneyIn, spent, paymentCharges, moneyOut,
    balance: r2(moneyIn - moneyOut), incomeByCategory: byCategory("income", income), expenseByCategory: byCategory("expense", expenses),
    withoutBill: expenses.filter((e) => !e.hasBill).length,
  };
}
export type FinanceSummary = ReturnType<typeof financeSummary>;

export type CreditRow = { credits: number; description: string | null; reference: string | null };
function creditLabel(r: CreditRow) {
  const d = (r.description ?? "").trim();
  if (r.reference?.startsWith("cert:")) return "Certificates beyond the free ones";
  if (/^souvenir/i.test(d)) return /cover/i.test(d) ? "Souvenir cover" : "Souvenir book";
  if (/^ai writing/i.test(d)) return "AI writing";
  if (/^ai (certificate|complete)/i.test(d)) return "AI certificate design";
  return d || "Other";
}
/** What the credits spent on this event were used for, biggest first. Credits added are ignored. */
export function creditUse(rows: CreditRow[]) {
  const m = new Map<string, { label: string; count: number; credits: number }>();
  for (const r of rows.filter((x) => x.credits < 0)) {
    const label = creditLabel(r); const row = m.get(label) ?? { label, count: 0, credits: 0 };
    row.count += 1; row.credits -= r.credits; m.set(label, row);
  }
  const lines = [...m.values()].sort((a, b) => b.credits - a.credits);
  return { lines, credits: lines.reduce((s, l) => s + l.credits, 0) };
}
/** Average rupees this organization really paid for one credit; null when it has only used free credits. */
export function rupeesPerCredit(recharges: { credits: number; amountInr: number }[]) {
  const paid = recharges.filter((r) => r.credits > 0 && r.amountInr > 0);
  const credits = paid.reduce((s, r) => s + r.credits, 0);
  return credits ? paid.reduce((s, r) => s + r.amountInr, 0) / credits : null;
}

export const MAX_BILL_BYTES = 3 * 1024 * 1024;
export type BillType = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
/** The real type of an uploaded bill, read from its first bytes; null for anything that is not a picture or PDF. */
export function billType(b: Uint8Array): BillType | null {
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  return at(0, "%PDF-") ? "application/pdf" : null;
}

// A typed name starting with = + - or @ would run as a formula when the sheet opens in Excel, so it is marked as text.
function cell(v: string | number) {
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** The whole account as one sheet: summary first, then every entry. */
export function financeCsv(title: string, s: FinanceSummary, entries: MoneyEntry[]) {
  const rows: (string | number)[][] = [
    ["Event", title], [],
    ["Fees paid online (INR)", s.feesOnline], ["Fees paid by cash or at the counter (INR)", s.feesOffline], ["Other income (INR)", s.otherIncome], ["Total money in (INR)", s.moneyIn],
    ["Expenses (INR)", s.spent], ["Online payment charges (INR)", s.paymentCharges], ["Total money out (INR)", s.moneyOut], ["Balance (INR)", s.balance], [],
    ["Date", "Type", "Category", "Details", "Paid to / received from", "Handled by", "Mode", "Income (INR)", "Expense (INR)", "Bill attached"],
    ...sortEntries(entries).map((e) => [e.date, e.kind === "income" ? "Income" : "Expense", categoryLabel(e.kind, e.category), e.title, e.party, e.handledBy, modeLabel(e.mode),
      e.kind === "income" ? e.amount : "", e.kind === "expense" ? e.amount : "", e.hasBill ? "Yes" : "No"]),
  ];
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\n");
}
/** Only the expenses, oldest first, with their total at the end. */
export function expenseCsv(title: string, entries: MoneyEntry[]) {
  const list = sortEntries(entries.filter((e) => e.kind === "expense"));
  const rows: (string | number)[][] = [
    ["Event", title], [], ["Date", "Category", "Details", "Paid to", "Handled by", "Mode", "Bill attached", "Amount (INR)"],
    ...list.map((e) => [e.date, categoryLabel(e.kind, e.category), e.title, e.party, e.handledBy, modeLabel(e.mode), e.hasBill ? "Yes" : "No", e.amount]),
    ["Total", "", "", "", "", "", "", total(list)],
  ];
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\n");
}
export const sortEntries = (entries: MoneyEntry[]) => [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
