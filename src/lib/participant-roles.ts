import { phrasesFor, splitCertLanguage } from "@/lib/certificate-phrases";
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

/** The certificate sentence for a role, in the certificate's language(s). Returns null for plain participants (keep organizer's own text). */
export function roleCitation(role: string | null | undefined, detail: string | null | undefined, event: string, lang = "en"): string | null {
  const d = detail?.trim() || undefined;
  const out = splitCertLanguage(lang).map((l) => phrasesFor(l).role(role, d, event)).filter((x): x is string => Boolean(x));
  return out.length ? out.join("\n") : null;
}
