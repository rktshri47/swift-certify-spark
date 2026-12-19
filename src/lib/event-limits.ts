// Event allowance: every organization gets one lifetime pilot event. After that,
// Institutional Pro / Enterprise are uncapped; everyone else needs one pass (Standard or Conference Pro) per new event.
// Which pass is used and what the event then unlocks is decided in event-level.ts; `passes` here is both kinds together.
// A certificate batch ("Certificates only") is never counted here and never needs a pass:
// callers pass the number of full events only (see fullEventCount).
export const FREE_PILOT_EVENT_LIMIT = 1;

const UNCAPPED = new Set(["institutional_pro", "enterprise"]);

export function eventAllowance(tier: string | null | undefined, passes = 0): number {
  return tier && UNCAPPED.has(tier) ? Infinity : FREE_PILOT_EVENT_LIMIT + Math.max(0, passes);
}

/** Whether a new event needs (and will use up) one Event Pass. */
export function needsEventPass(tier: string | null | undefined, existingEvents: number): boolean {
  return !(tier && UNCAPPED.has(tier)) && existingEvents >= FREE_PILOT_EVENT_LIMIT;
}

// Applies to everyone in the organization, platform admins included: the plan decides, not the viewer.
export function canCreateEvent(tier: string | null | undefined, existingEvents: number, passes = 0): boolean {
  return !needsEventPass(tier, existingEvents) || passes >= 1;
}

export const FREE_EVENT_LIMIT_MESSAGE = "Your pilot event is already used. To run your next full event, buy a Standard Event Pass or a Conference Pro Pass, or choose Institution Pro.";

/** Full events only: certificate batches use neither the pilot nor an Event Pass. */
export function fullEventCount(events: readonly { certificateOnly?: boolean | null }[]): number {
  return events.filter((e) => !e.certificateOnly).length;
}

/** What starting one more full event (new, or a certificate batch turned into one) uses up. */
export type FullEventCost = "included" | "pilot" | "pass" | "blocked";
export function fullEventCost(tier: string | null | undefined, fullEvents: number, passes = 0): FullEventCost {
  if (!needsEventPass(tier, fullEvents)) return tier && UNCAPPED.has(tier) ? "included" : "pilot";
  return passes >= 1 ? "pass" : "blocked";
}
