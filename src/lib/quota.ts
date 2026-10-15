export type TierDefaults = Record<"free_community" | "pay_per_event" | "institutional_pro" | "enterprise", number>;

/** Monthly free-certificate allowance: an institution's override wins over its plan default (mirrors issue_certificate_with_credit). */
export function effectiveQuota(tier: keyof TierDefaults, customQuota: number | null, defaults: TierDefaults) {
  return customQuota ?? defaults[tier] ?? 0;
}
