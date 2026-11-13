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
