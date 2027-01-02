// Pure payout math shared by the organizer Accounts tab, SuperAdmin panel and server.
export type PayoutStatus = "nothing_due" | "pending" | "partial" | "settled";
export type PayoutEntry = { amount: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** `coveredFees` are the event fees whose charges the participant already paid as a convenience fee; those reach the organizer in full. */
export function payoutSummary(input: { onlineCollected: number; coveredFees?: number; gatewayFeePercent: number; platformFeePercent: number; entries: PayoutEntry[] }) {
  const gross = Math.max(0, input.onlineCollected);
  const charged = Math.max(0, gross - Math.max(0, input.coveredFees ?? 0));
  const gatewayFee = r2((charged * Math.max(0, input.gatewayFeePercent)) / 100);
  const platformFee = r2((charged * Math.max(0, input.platformFeePercent)) / 100);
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

// Bank accounts: an organization can keep several; each event uses its chosen one, else the primary.
export type BankStatus = "pending" | "verified" | "rejected";
export const MAX_BANK_ACCOUNTS = 10;
export const BANK_STATUS_LABEL: Record<BankStatus, string> = { pending: "Waiting for verification", verified: "Verified", rejected: "Not accepted" };
export function pickEventAccount(accounts: { id: string; isPrimary: boolean }[], chosenId: string | null): string | null {
  if (chosenId && accounts.some((a) => a.id === chosenId)) return chosenId;
  return accounts.find((a) => a.isPrimary)?.id ?? accounts[0]?.id ?? null;
}
/** Changing holder, account number or IFSC needs fresh verification; label/UPI/bank name edits do not. */
export function bankStatusAfterEdit(old: { status: BankStatus; holder: string; account: string; ifsc: string }, next: { holder: string; account: string; ifsc: string }): BankStatus {
  const same = old.holder.trim().toLowerCase() === next.holder.trim().toLowerCase() && old.account === next.account && old.ifsc.toUpperCase() === next.ifsc.toUpperCase();
  return same ? old.status : "pending";
}
export const canPayToAccount = (status: BankStatus) => status === "verified";
