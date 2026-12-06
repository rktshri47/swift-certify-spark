import { phrasesFor, splitCertLanguage } from "@/lib/certificate-phrases";
/** Certificate roles. Everyone defaults to "participant"; organizers assign the rest. */
export const PARTICIPANT_ROLES = [
  { id: "participant", label: "Participant", detail: null },
  { id: "presenter", label: "Paper / poster presenter", detail: "Paper title" },
  { id: "co_author", label: "Paper co-author", detail: "Paper title" },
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
export function roleCitation(role: string | null | undefined, detail: string | null | undefined, event: string, lang = "en", withNames: string[] = []): string | null {
  const d = detail?.trim() || undefined;
  const names = withNames.map((n) => n.trim()).filter(Boolean);
  // "A", "A and B", "A, B and C"; a longer list names the first three "and others" so the line still fits the page.
  const joined = (and: string, others: string) => {
    const shown = names.length > 3 ? [...names.slice(0, 3), others] : names;
    return shown.length < 2 ? shown[0] : `${shown.slice(0, -1).join(", ")} ${and} ${shown[shown.length - 1]}`;
  };
  const out = splitCertLanguage(lang).map((l) => { const ph = phrasesFor(l); return ph.role(role, d, event, joined(ph.and, ph.others)); }).filter((x): x is string => Boolean(x));
  return out.length ? out.join("\n") : null;
}
