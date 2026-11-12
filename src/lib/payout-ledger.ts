// Pure payout math shared by the organizer Accounts tab, SuperAdmin panel and server.
export type PayoutStatus = "nothing_due" | "pending" | "partial" | "settled";
export type PayoutEntry = { amount: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function payoutSummary(input: { onlineCollected: number; gatewayFeePercent: number; platformFeePercent: number; entries: PayoutEntry[] }) {
  const gross = Math.max(0, input.onlineCollected);
  const gatewayFee = r2((gross * Math.max(0, input.gatewayFeePercent)) / 100);
  const platformFee = r2((gross * Math.max(0, input.platformFeePercent)) / 100);
  const netPayable = r2(Math.max(0, gross - gatewayFee - platformFee));
  const disbursed = r2(input.entries.reduce((s, e) => s + Number(e.amount || 0), 0));
  const balance = r2(Math.max(0, netPayable - disbursed));
  const status: PayoutStatus = netPayable <= 0 ? "nothing_due" : disbursed <= 0 ? "pending" : balance > 0 ? "partial" : "settled";
  return { gross, gatewayFee, platformFee, netPayable, disbursed, balance, status, installments: input.entries.length };
}

/** A new installment may not exceed what is still owed. */
export function canRecordInstallment(amount: number, balance: number) {
  return amount > 0 && r2(amount) <= r2(balance);
}

export const PAYOUT_STATUS_LABEL: Record<PayoutStatus, string> = {
  nothing_due: "No online money yet", pending: "Not paid yet", partial: "Partly paid", settled: "Fully settled",
};
