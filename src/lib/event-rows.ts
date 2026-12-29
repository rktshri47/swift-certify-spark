import { linkedinUrl, type SpeakerDetails } from "./speaker-details";

type Row = { time: string; title: string };
type Person = { name: string; role: string; photo?: string | null } & SpeakerDetails;
type Partner = { name: string; role: string; logoUrl: string | null };

const has = (v: string | null | undefined) => Boolean(v?.trim());

/** What a schedule row still needs, or null when it is complete or completely empty. */
export const scheduleGap = (r: Row): string | null =>
  has(r.time) === has(r.title) ? null : has(r.title) ? "Please add the time of this session." : "Please add the name of this session.";
export const speakerGap = (s: Person): string | null =>
  !has(s.name) && [s.role, s.photo, s.organization, s.bio, s.linkedin, s.session].some(has) ? "Please add the speaker's name."
    : has(s.linkedin) && !linkedinUrl(s.linkedin) ? "Please paste a LinkedIn link that starts with https://www.linkedin.com/" : null;
/** The role is filled in by itself on a new row, so a role alone does not count as something typed. */
export const partnerGap = (p: Partner): string | null => (!has(p.name) && has(p.logoUrl) ? "Please add the name of this co-host or sponsor." : null);

/** The first half-filled row of the event, so it is never dropped without a word. `row` matches the data-row mark in the editor. */
export function firstGap(e: { schedule: Row[]; speakers: Person[]; partners: Partner[] }): { row: string; message: string } | null {
  const find = <T,>(items: T[], gap: (item: T) => string | null, key: string, label: string) => {
    const i = items.findIndex((x) => gap(x));
    return i < 0 ? null : { row: `${key}-${i}`, message: `${label}, row ${i + 1}: ${gap(items[i]!)}` };
  };
  return find(e.speakers, speakerGap, "speaker", "Speakers") ?? find(e.partners, partnerGap, "partner", "Co-hosts and sponsors") ?? find(e.schedule, scheduleGap, "schedule", "Schedule");
}

/** The co-hosts and sponsors saved with an event, with the private reference of each logo. */
export function readEventPartners(value: unknown): { name: string; role: string; logo: string | null }[] {
  return (Array.isArray(value) ? value : []).map((x: { name?: unknown; role?: unknown; logoUrl?: unknown } | null) => ({
    name: typeof x?.name === "string" ? x.name.trim() : "", role: typeof x?.role === "string" ? x.role.trim() : "", logo: typeof x?.logoUrl === "string" ? x.logoUrl : null,
  })).filter((x) => x.name);
}
