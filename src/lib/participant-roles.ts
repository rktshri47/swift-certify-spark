/** Certificate roles. Everyone defaults to "participant"; organizers assign the rest. */
export const PARTICIPANT_ROLES = [
  { id: "participant", label: "Participant", detail: null },
  { id: "presenter", label: "Paper / poster presenter", detail: "Paper title" },
  { id: "winner", label: "Winner / prize", detail: "Position and competition (e.g. 1st Prize in Debate)" },
  { id: "speaker", label: "Speaker / resource person", detail: "Topic (optional)" },
  { id: "chief_guest", label: "Chief guest / guest of honour", detail: "Title (optional)" },
  { id: "judge", label: "Judge / jury", detail: "Competition (optional)" },
  { id: "session_chair", label: "Session chair", detail: "Session (optional)" },
  { id: "organizer", label: "Organizing team", detail: "Responsibility (optional)" },
  { id: "volunteer", label: "Volunteer", detail: null },
] as const;
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number]["id"];
export const ROLE_IDS = PARTICIPANT_ROLES.map((r) => r.id) as [ParticipantRole, ...ParticipantRole[]];
/** Roles a participant may pick for themselves; the rest are set only by organizers. */
export const SELF_ROLES: ParticipantRole[] = ["participant", "presenter"];

export const roleLabel = (role: string | null | undefined) => PARTICIPANT_ROLES.find((r) => r.id === role)?.label ?? "Participant";

/** The certificate sentence for a role. Returns null for plain participants (keep organizer's own text). */
export function roleCitation(role: string | null | undefined, detail: string | null | undefined, event: string): string | null {
  const d = detail?.trim();
  switch (role) {
    case "presenter": return d ? `for presenting the paper titled "${d}" in ${event}` : `for presenting a paper in ${event}`;
    case "winner": return d ? `for securing ${d} in ${event}` : `for winning a prize in ${event}`;
    case "speaker": return d ? `in grateful recognition of the talk on "${d}" at ${event}` : `in grateful recognition of speaking at ${event}`;
    case "chief_guest": return `in grateful recognition of gracing ${event} as ${d || "Chief Guest"}`;
    case "judge": return d ? `for serving as a judge for ${d} in ${event}` : `for serving as a judge in ${event}`;
    case "session_chair": return d ? `for chairing the session "${d}" in ${event}` : `for chairing a session in ${event}`;
    case "organizer": return d ? `for valuable contribution as ${d} in organizing ${event}` : `for valuable contribution in organizing ${event}`;
    case "volunteer": return `for dedicated service as a volunteer in ${event}`;
    default: return null;
  }
}
