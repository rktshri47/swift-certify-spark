// Event allowance: every organization gets one lifetime pilot event. After that,
// Institutional Pro / Enterprise are uncapped; everyone else needs one Event Pass per new event.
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

export const FREE_EVENT_LIMIT_MESSAGE = "Your pilot event is already used. To run your next event, buy an Event Pass or upgrade to Institutional Pro.";
