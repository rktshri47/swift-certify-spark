/** Counts for account navigation; certificate issuance and eligibility remain server-owned. */
export function accountCounts(
  registrations: readonly { isCompleted: boolean; issued: boolean }[],
  workspaces: readonly { events: readonly { id: string }[] }[],
) {
  return {
    hosted: new Set(workspaces.flatMap((workspace) => workspace.events.map((event) => event.id))).size,
    upcoming: registrations.filter((registration) => !registration.isCompleted).length,
    certificates: registrations.filter((registration) => registration.issued).length,
  };
}