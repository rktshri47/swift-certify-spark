export type FeeTier = { name: string; fee: number; earlyFee: number | null };

/** Fee due for a category on a given date. Early-bird applies through the end of the deadline instant. */
export function feeFor(opts: { flatFee: number; tiers: FeeTier[]; earlyBirdUntil: string | null; category?: string | null; now?: Date }): { amount: number; early: boolean } {
  const now = opts.now ?? new Date();
  const tier = opts.tiers.find((t) => t.name === opts.category) ?? null;
  const base = tier ? tier.fee : opts.flatFee;
  const early = !!opts.earlyBirdUntil && now.getTime() <= new Date(opts.earlyBirdUntil).getTime() && tier?.earlyFee != null && tier.earlyFee < base;
  return { amount: early ? tier!.earlyFee! : base, early };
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
