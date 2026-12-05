export type FeeTier = { name: string; fee: number; earlyFee: number | null };

/** Fee due for a category on a given date. Early-bird applies through the end of the deadline instant. */
export function feeFor(opts: { flatFee: number; tiers: FeeTier[]; earlyBirdUntil: string | null; flatEarlyFee?: number | null; category?: string | null; now?: Date }): { amount: number; early: boolean } {
  const now = opts.now ?? new Date();
  const tier = opts.tiers.find((t) => t.name === opts.category) ?? null;
  const base = tier ? tier.fee : opts.flatFee;
  const earlyFee = tier ? tier.earlyFee : (opts.tiers.length ? null : opts.flatEarlyFee ?? null);
  const early = !!opts.earlyBirdUntil && now.getTime() <= new Date(opts.earlyBirdUntil).getTime() && earlyFee != null && earlyFee < base;
  return { amount: early ? earlyFee! : base, early };
}

/** Organizer hint for an early-bird date (YYYY-MM-DD, local). Past events allow back-dated records. */
export function earlyBirdWarning(opts: { earlyBirdDate: string; eventStart: string; eventEnded: boolean; now?: Date }): string | null {
  if (!opts.earlyBirdDate || opts.eventEnded) return null;
  const now = opts.now ?? new Date();
  const until = new Date(`${opts.earlyBirdDate}T23:59:59`);
  if (until.getTime() < now.getTime()) return "This date has already passed, so no one will get the early-bird fee. Please pick today or a later date.";
  if (opts.eventStart && until.getTime() > new Date(opts.eventStart).getTime()) return "This date is after the event starts. Early-bird usually ends before the event day.";
  return null;
}

export type FeeChoice = "pending" | "paid" | "exempt";

/** Organizer's fee decision for one attendee → stored payment fields. Exempt always means ₹0 due. */
export function paymentFieldsFor(choice: FeeChoice, due: number) {
  if (choice === "exempt") return { payment_status: "exempt", fee_due_inr: 0, amount_paid_inr: 0 };
  if (due <= 0) return { payment_status: "not_required", fee_due_inr: 0, amount_paid_inr: null };
  if (choice === "paid") return { payment_status: "paid", fee_due_inr: due, amount_paid_inr: due };
  return { payment_status: "pending", fee_due_inr: due, amount_paid_inr: null };
}

/** "No Fee = No Certificate": only a pending (unpaid) fee blocks the certificate. */
export const feeBlocksCertificate = (paymentStatus: string | null | undefined) => paymentStatus === "pending";

/** When an organizer changes the event fee, unpaid attendees move to the new rate. Paid/exempt rows are never touched; tiered rows without a category wait for the attendee to choose. */
export function pendingFeeUpdates(rows: { id: string; payment_status: string; fee_category: string | null; fee_due_inr: number | null }[], fees: { isPaid: boolean; flatFee: number; tiers: FeeTier[]; earlyBirdUntil: string | null; flatEarlyFee?: number | null }, now?: Date) {
  const out: { id: string; payment_status: string; fee_due_inr: number }[] = [];
  for (const r of rows) {
    if (r.payment_status !== "pending") continue;
    if (fees.tiers.length && !fees.tiers.some((t) => t.name === r.fee_category)) continue;
    const due = fees.isPaid ? feeFor({ ...fees, category: r.fee_category, ...(now ? { now } : {}) }).amount : 0;
    if (due === (r.fee_due_inr ?? 0)) continue;
    out.push({ id: r.id, payment_status: due > 0 ? "pending" : "not_required", fee_due_inr: due });
  }
  return out;
}

/** Fee list shown on the public event page: today's amount per category, with the regular amount while early-bird runs. */
export function publicFeeRows(fee: { isPaid: boolean; flatFee: number; tiers: FeeTier[]; earlyBirdUntil: string | null; flatEarlyFee?: number | null }, now?: Date): { name: string; amount: number; regular: number | null }[] {
  if (!fee.isPaid) return [];
  const row = (name: string, category: string | null, regular: number) => {
    const f = feeFor({ ...fee, category, ...(now ? { now } : {}) });
    return { name, amount: f.amount, regular: f.early ? regular : null };
  };
  const tiers = fee.tiers.filter((t) => t.name.trim());
  if (tiers.length) return tiers.map((t) => row(t.name, t.name, t.fee));
  return fee.flatFee > 0 ? [row("Registration", null, fee.flatFee)] : [];
}
