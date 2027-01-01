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

/** Older saved designs opt in explicitly; a newly composed design includes available personal details. */
export function certificatePersonalEnabled(template: { layout: { personalDetails?: boolean | undefined } } | null | undefined, hasNewGuardian = false): boolean {
  return template ? template.layout.personalDetails === true : hasNewGuardian;
}

/** Neutral labels: never infer gender, parent relationship, student status or membership. */
export function certificatePersonLines(person: { guardianName?: string | null; recipientOrganization?: string | null; designation?: string | null }, language = "en"): string[] {
  const guardian = person.guardianName?.trim();
  const organization = person.recipientOrganization?.trim();
  const designation = person.designation?.trim();
  return splitCertLanguage(language).flatMap((lang) => [
    guardian ? `${lang === "hi" ? "पिता / अभिभावक" : "Father / Guardian"}: ${guardian}` : "",
    organization ? `${lang === "hi" ? "संस्था / विद्यालय" : "Organization / School"}: ${organization}` : "",
    designation ? `${lang === "hi" ? "पद / कक्षा" : "Designation / Class"}: ${designation}` : "",
  ].filter(Boolean));
}

/** What a certificate shows about the person's group. Saved designs without a choice show nothing; with no saved design at all the name prints. */
export type GroupDisplay = "off" | "name" | "name_role";
export function certificateGroupDisplay(template: { layout: { groupDisplay?: GroupDisplay | undefined } } | null | undefined): GroupDisplay {
  return template ? template.layout.groupDisplay ?? "off" : "name";
}

/** "Team Rudra" or "Team Rudra — Lead"; null when there is no group or the design leaves it out. The group code never prints. */
export function certificateGroupLine(person: { groupName?: string | null; groupRole?: string | null }, display: GroupDisplay, language = "en"): string | null {
  const name = person.groupName?.trim();
  if (!name || display === "off") return null;
  if (display === "name" || !person.groupRole) return name;
  const lead = person.groupRole === "lead";
  const words = splitCertLanguage(language).map((lang) => (lang === "hi" ? (lead ? "समूह प्रमुख" : "सदस्य") : lead ? "Lead" : "Member"));
  return `${name} — ${[...new Set(words)].join(" / ")}`;
}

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
