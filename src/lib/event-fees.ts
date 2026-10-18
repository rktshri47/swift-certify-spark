export type FeeTier = { name: string; fee: number; earlyFee: number | null };

/** Fee due for a category on a given date. Early-bird applies through the end of the deadline instant. */
export function feeFor(opts: { flatFee: number; tiers: FeeTier[]; earlyBirdUntil: string | null; category?: string | null; now?: Date }): { amount: number; early: boolean } {
  const now = opts.now ?? new Date();
  const tier = opts.tiers.find((t) => t.name === opts.category) ?? null;
  const base = tier ? tier.fee : opts.flatFee;
  const early = !!opts.earlyBirdUntil && now.getTime() <= new Date(opts.earlyBirdUntil).getTime() && tier?.earlyFee != null && tier.earlyFee < base;
  return { amount: early ? tier!.earlyFee! : base, early };
}
