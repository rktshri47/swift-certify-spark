/** Optional extras of a speaker, kept with the event page. Speakers saved earlier do not have them. */
export type SpeakerDetails = { organization?: string | undefined; bio?: string | undefined; linkedin?: string | undefined; session?: string | undefined };
export const BIO_MAX = 400;

/** The link when it is a secure LinkedIn address, otherwise null. Checked when saving and again before it is shown. */
export function linkedinUrl(value: unknown): string | null {
  if (typeof value !== "string" || !/^https:\/\//i.test(value.trim())) return null;
  try {
    const u = new URL(value.trim());
    return !u.username && !u.password && (u.hostname === "linkedin.com" || u.hostname.endsWith(".linkedin.com")) && u.pathname.length > 1 ? u.href : null;
  } catch { return null; }
}

/** Only the extras that hold something, so an empty box is neither saved nor shown. */
export function speakerDetails(s: { [K in keyof SpeakerDetails]?: unknown }): SpeakerDetails {
  const out: SpeakerDetails = {};
  for (const key of ["organization", "bio", "session"] as const) { const v = s[key]; if (typeof v === "string" && v.trim()) out[key] = v.trim(); }
  const link = linkedinUrl(s.linkedin); if (link) out.linkedin = link;
  return out;
}
