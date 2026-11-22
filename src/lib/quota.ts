export type TierDefaults = Record<"free_community" | "pay_per_event" | "institutional_pro" | "enterprise", number>;

/** Monthly free-certificate allowance: an institution's override wins over its plan default (mirrors issue_certificate_with_credit). */
export function effectiveQuota(tier: keyof TierDefaults, customQuota: number | null, defaults: TierDefaults) {
  return customQuota ?? defaults[tier] ?? 0;
}

export type QuotaState = "ok" | "near" | "using_credits" | "blocked";

/** Near = 80% of the monthly free certificates used. Past the limit, credits are used; with no credits, new certificates stop. */
export function quotaState(quota: number, used: number, walletCredits: number): QuotaState {
  if (used >= quota) return walletCredits >= 1 ? "using_credits" : "blocked";
  if (quota > 0 && used >= quota * 0.8) return "near";
  return "ok";
}

/** Start of the current month in India time, matching the certificate issuing rule. */
export function istMonthStart(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600 * 1000);
}

/** Free certificates still available this month (never negative). */
export function freeLeft(quota: number, used: number) {
  return Math.max(0, quota - used);
}
