// Event allowance per plan: Free Community gets one lifetime pilot event; paid plans are not capped here.
export const FREE_PILOT_EVENT_LIMIT = 1;

export function eventAllowance(tier: string | null | undefined): number {
  return tier === "free_community" || !tier ? FREE_PILOT_EVENT_LIMIT : Infinity;
}

export function canCreateEvent(tier: string | null | undefined, existingEvents: number, isPlatformAdmin = false): boolean {
  if (isPlatformAdmin) return true;
  return existingEvents < eventAllowance(tier);
}

export const FREE_EVENT_LIMIT_MESSAGE = "The Free plan includes one pilot event. To run your next event, choose a Pay-per-Event pass or upgrade to Institutional Pro.";
