/** Online convenience fee: what the participant pays, what is deducted and what the organizer receives for one online fee payment. */
export type OnlineRates = { gateway: number; platform: number };
type RateRow = { gateway_fee_percent?: number | string | null; platform_fee_percent?: number | string | null } | null | undefined;
type DefaultRow = { default_gateway_fee_percent?: number | string | null; default_platform_fee_percent?: number | string | null } | null | undefined;

const r2 = (n: number) => Math.round(n * 100) / 100;
const pct = (n: number) => Math.max(0, Number(n) || 0);

/** An event's own charges win over the platform default. */
export function ratesFor(own: RateRow, defaults: DefaultRow): OnlineRates {
  return {
    gateway: Number(own?.gateway_fee_percent ?? defaults?.default_gateway_fee_percent ?? 2.36),
    platform: Number(own?.platform_fee_percent ?? defaults?.default_platform_fee_percent ?? 0),
  };
}

export const totalPercent = (r: OnlineRates) => pct(r.gateway) + pct(r.platform);

/** Added on top of the fee so that, after the charges are taken from the whole payment, the full fee is left. Rounded up to the paisa. */
export function convenienceFee(fee: number, percent: number): number {
  const p = pct(percent);
  if (fee <= 0 || p <= 0 || p >= 100) return 0;
  return r2(Math.ceil((fee / (1 - p / 100)) * 100 - 1e-6) / 100 - fee);
}

export type FeeSplit = { fee: number; convenienceFee: number; total: number; organizerGets: number };
export function splitFee(fee: number, rates: OnlineRates, onTop: boolean): FeeSplit {
  if (onTop) { const extra = convenienceFee(fee, totalPercent(rates)); return { fee, convenienceFee: extra, total: r2(fee + extra), organizerGets: fee }; }
  return { fee, convenienceFee: 0, total: fee, organizerGets: r2(Math.max(0, fee - r2((fee * pct(rates.gateway)) / 100) - r2((fee * pct(rates.platform)) / 100))) };
}

/** Written on the payment order, so the amounts are fixed when the participant pays even if rates or settings change later. */
export function feeOrderNotes(participantId: string, split: FeeSplit, onTop: boolean): Record<string, string> {
  return { kind: "fee", participantId, ...(onTop ? { convenienceFeeInr: split.convenienceFee.toFixed(2) } : {}) };
}

/** Stored payment fields for a verified order. A null convenience fee means the charges come out of the event fee at payout. */
export function onlinePaidFields(order: { amountInr: number; notes: Record<string, string | undefined> }, paymentId: string, now = new Date()) {
  const noted = order.notes["convenienceFeeInr"];
  const n = noted == null || noted === "" ? NaN : Number(noted);
  const extra = Number.isFinite(n) && n >= 0 && n < order.amountInr ? r2(n) : null;
  return {
    payment_status: "paid", amount_paid_inr: Math.round(order.amountInr - (extra ?? 0)), convenience_fee_inr: extra,
    payment_reference: paymentId, payment_mode: "online", payment_received_at: now.toISOString(), pending_order_id: null,
  };
}

/** ₹500 or ₹520.73 — paise only when there are any. */
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
