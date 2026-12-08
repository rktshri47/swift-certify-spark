// Yearly (Institution Pro) and custom (Enterprise) plans always have an end date; Pay per event runs on Event Passes and Free never ends.
export const TIMED_TIERS = ["institutional_pro", "enterprise"] as const;
/** Days before the end date from which the organizer is reminded to renew. */
export const RENEW_NOTICE_DAYS = 30;
const DAY = 864e5;

export function isTimedTier(tier: string | null | undefined) {
  return (TIMED_TIERS as readonly string[]).includes(String(tier ?? ""));
}

/** Same calendar day, one year later. */
export function addOneYear(from: Date) {
  const d = new Date(from.getTime());
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d;
}

/** A renewal bought before the end date starts where the running year ends, so no paid day is lost; after the end date it starts now. */
export function renewedExpiry(currentExpiry: string | null | undefined, now = new Date()) {
  const cur = currentExpiry ? new Date(currentExpiry) : null;
  return addOneYear(cur && cur.getTime() > now.getTime() ? cur : now);
}

/** "Valid till" day chosen by the platform: the plan runs to the end of that day in India. */
export function endOfIndiaDay(day: string) {
  return new Date(`${day}T23:59:59+05:30`);
}

export type PlanValidity = {
  /** none = plan has no end date; active; ending = inside the renewal notice; expired = the yearly/custom plan is over. */
  state: "none" | "active" | "ending" | "expired";
  /** The yearly/custom plan the dates belong to (the ended one when expired). */
  plan: string | null;
  startedAt: string | null;
  validTill: string | null;
  daysLeft: number | null;
};

export function planValidity(o: { tier: string | null | undefined; plan_started_at?: string | null; plan_expires_at?: string | null; lapsed_tier?: string | null }, now = new Date()): PlanValidity {
  const till = o.plan_expires_at ?? null;
  const base = { startedAt: o.plan_started_at ?? null, validTill: till };
  if (isTimedTier(o.tier) && till) {
    const left = new Date(till).getTime() - now.getTime();
    if (left <= 0) return { ...base, state: "expired", plan: String(o.tier), daysLeft: 0 };
    const daysLeft = Math.ceil(left / DAY);
    return { ...base, state: daysLeft <= RENEW_NOTICE_DAYS ? "ending" : "active", plan: String(o.tier), daysLeft };
  }
  if (o.lapsed_tier && till) return { ...base, state: "expired", plan: o.lapsed_tier, daysLeft: 0 };
  return { state: "none", plan: null, startedAt: null, validTill: null, daysLeft: null };
}

/** Day as shown to people in India, e.g. "8 Dec 2027". */
export function planDay(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "";
}

/** Value for a date input (India day). */
export function planDayInput(iso: string | null | undefined) {
  return iso ? new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10) : "";
}
