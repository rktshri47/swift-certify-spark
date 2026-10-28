/** Builds the common certificate's title, subtitle and body from saved event details. */
export type CertInclude = { event: boolean; date: boolean; venue: boolean; organization: boolean; partners: boolean };
export const DEFAULT_INCLUDE: CertInclude = { event: true, date: true, venue: true, organization: true, partners: true };

export type EventInfo = { title: string; organizationName: string; startDate: string | null; endDate: string | null; venueName: string; partnerNames: string[] };

const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
export function eventDateText(start: string | null, end: string | null): string {
  if (!start) return "";
  const a = new Date(start), b = end ? new Date(end) : null;
  if (!b || fmt(a) === fmt(b)) return fmt(a);
  return `${fmt(a)} to ${fmt(b)}`;
}

export function buildCertificateText(info: EventInfo, inc: CertInclude) {
  const date = inc.date ? eventDateText(info.startDate, info.endDate) : "";
  const venue = inc.venue ? info.venueName.trim() : "";
  const partners = inc.partners ? info.partnerNames.filter(Boolean).slice(0, 3).join(", ") : "";
  const subtitleParts = [inc.organization ? "{organization}" : "", partners ? `In association with ${partners}` : ""].filter(Boolean);
  const where = [date ? `held on ${date}` : "", venue ? `at ${venue}` : ""].filter(Boolean).join(" ");
  const body = (inc.event ? `for participating in {event}` : "for participating in this event") + (where ? `\n${where}` : "");
  return { heading: "Certificate of Participation", subtitle: subtitleParts.join(" · ").slice(0, 160), body: body.slice(0, 200) };
}
