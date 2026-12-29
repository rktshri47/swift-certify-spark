/** Still to come or running now: not closed by the organiser and not past its end. */
export const isUpcoming = (r: { isCompleted: boolean; isPublished?: boolean; startDate?: string; endDate?: string | null }, now = Date.now()) =>
  !r.isCompleted && r.isPublished !== false && !(r.startDate && isEventOver(r.startDate, r.endDate, now));

import { isEventOver } from "./event-dates";

/** Counts for account navigation; certificate issuance and eligibility remain server-owned. */
export function accountCounts(
  registrations: readonly { isCompleted: boolean; issued: boolean; isPublished?: boolean; startDate?: string; endDate?: string | null }[],
  workspaces: readonly { events: readonly { id: string }[] }[],
  now = Date.now(),
) {
  return {
    hosted: new Set(workspaces.flatMap((workspace) => workspace.events.map((event) => event.id))).size,
    upcoming: registrations.filter((registration) => isUpcoming(registration, now)).length,
    certificates: registrations.filter((registration) => registration.issued).length,
  };
}