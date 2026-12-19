export type TierDefaults = Record<"free_community" | "pay_per_event" | "institutional_pro" | "enterprise", number> & { conference_pro?: number };

/** Included certificate allowance: an institution's override wins over its plan default (mirrors issue_certificate_with_credit). */
export function effectiveQuota(tier: "free_community" | "pay_per_event" | "institutional_pro" | "enterprise", customQuota: number | null, defaults: TierDefaults, eventLevel = "standard") {
  return customQuota ?? (tier === "pay_per_event" && eventLevel === "conference_pro" ? defaults.conference_pro ?? defaults.pay_per_event : defaults[tier]) ?? 0;
}

/** Pay-per-event plans get a fixed allowance for the whole event; it never refills monthly. Other plans count per month. */
export function countsPerEvent(tier: string, certificateOnly = false) {
  return tier === "pay_per_event" && !certificateOnly;
}

/** A certificate batch never draws on an Event Pass allowance: under pay-per-event it gets the Free plan's monthly certificates, shared by all batches (mirrors issue_certificate_with_credit). */
export function batchOnFreeAllowance(tier: string, certificateOnly: boolean) {
  return tier === "pay_per_event" && certificateOnly;
}

/** The free certificates one event draws on: its plan's allowance, or the Free monthly one for a pay-per-event batch. */
export function allowanceFor(tier: "free_community" | "pay_per_event" | "institutional_pro" | "enterprise", customQuota: number | null, defaults: TierDefaults, certificateOnly = false, eventLevel = "standard") {
  return batchOnFreeAllowance(tier, certificateOnly) ? defaults.free_community ?? 0 : effectiveQuota(tier, customQuota, defaults, eventLevel);
}

export type QuotaState = "ok" | "near" | "using_credits" | "blocked";

/** Near = 80% of the included certificates used. Past the limit, credits are used; with no credits, new certificates stop. */
export function quotaState(quota: number, used: number, walletCredits: number, certCost = 1): QuotaState {
  if (used >= quota) return certCost <= 0 || walletCredits >= certCost ? "using_credits" : "blocked";
  if (quota > 0 && used >= quota * 0.8) return "near";
  return "ok";
}

/** Start of the current month in India time, matching the certificate issuing rule. */
export function istMonthStart(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600 * 1000);
}

/** Included certificates still available in the applicable period (never negative). */
export function freeLeft(quota: number, used: number) {
  return Math.max(0, quota - used);
}

/** How many certificates can still be issued now: free ones left plus what the wallet covers at the SuperAdmin cost. Infinity when extra certificates cost 0. */
export function issuableNow(quota: number, used: number, walletCredits: number, certCost: number) {
  const left = Math.max(0, quota - used);
  if (certCost <= 0) return Infinity;
  return left + Math.floor(walletCredits / certCost);
}
