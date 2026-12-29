/** What is already saved for an event, read by the server. */
export type EventSetup = {
  details: boolean; program: boolean; design: boolean; names: boolean;
  /** Someone has registered through the event page, so the link has reached people. */
  webRegistration: boolean;
  /** Someone besides one organiser has access to the workspace. */
  gateStaff: boolean;
};
export type ChecklistStep = "details" | "program" | "names" | "design" | "publish" | "share" | "staff";

const LABEL: Record<ChecklistStep, string> = {
  details: "Add the description and place", program: "Add the schedule or speakers", names: "Add names", design: "Design the certificate",
  publish: "Publish the event", share: "Share the registration link", staff: "Add gate staff",
};

/** Whether the basics are filled in: a description, and a venue or (online) a joining link. */
export function detailsReady(e: { descriptions: unknown; venue: string | null; meetingUrl: string | null; virtual: boolean }): boolean {
  const texts = e.descriptions && typeof e.descriptions === "object" ? Object.values(e.descriptions) : [];
  return texts.some((t) => typeof t === "string" && t.trim() !== "") && Boolean((e.virtual ? e.meetingUrl : e.venue)?.trim());
}

/** The steps an organiser still has to do, in order. Empty when all is done or the event is over. */
export function checklist(s: EventSetup, e: { certificateOnly: boolean; published: boolean; over: boolean; virtual: boolean; canInvite: boolean }): { id: ChecklistStep; label: string }[] {
  const steps: [ChecklistStep, boolean][] = e.certificateOnly
    ? [["names", s.names], ["design", s.design]]
    : e.over ? []
    : [["details", s.details], ["program", s.program], ["design", s.design], ["publish", e.published], ["share", s.webRegistration],
      // An online event has no gate, and some plans cannot add people, so the step could never be finished there.
      ...(e.virtual || !e.canInvite ? [] : [["staff", s.gateStaff] as [ChecklistStep, boolean]])];
  return steps.filter(([, done]) => !done).map(([id]) => ({ id, label: LABEL[id] }));
}
