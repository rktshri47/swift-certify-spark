/** Builds the common certificate's title, subtitle and body from saved event details, in the chosen language(s). */
import { formatCertDate, phrasesFor, splitCertLanguage } from "@/lib/certificate-phrases";
import { purposeFor, type CertificateBatch } from "./certificate-batch";
export type CertInclude = { event: boolean; date: boolean; venue: boolean; organization: boolean; partners: boolean };
export const DEFAULT_INCLUDE: CertInclude = { event: true, date: true, venue: true, organization: true, partners: true };

export type EventInfo = { title: string; organizationName: string; startDate: string | null; endDate: string | null; venueName: string; partnerNames: string[]; certificateBatch?: CertificateBatch | null };

export function eventDateText(start: string | null, end: string | null, lang = "en"): string {
  if (!start) return "";
  const fmt = (d: Date) => formatCertDate(d, lang);
  const a = new Date(start), b = end ? new Date(end) : null;
  if (!b || fmt(a) === fmt(b)) return fmt(a);
  return phrasesFor(lang).dateRange(fmt(a), fmt(b));
}

function one(info: EventInfo, inc: CertInclude, lang: string) {
  const p = phrasesFor(lang);
  if (info.certificateBatch) {
    const purpose = purposeFor(info.certificateBatch.purpose);
    const body = lang === "hi" ? purpose.bodyHi : purpose.body;
    return { heading: lang === "hi" ? purpose.hi : purpose.en, partners: "", body: body.replaceAll("{event}", inc.event ? "{event}" : lang === "hi" ? "इस कार्यक्रम" : "this programme") };
  }
  const date = inc.date ? eventDateText(info.startDate, info.endDate, lang) : "";
  const venue = inc.venue ? info.venueName.trim() : "";
  const partners = inc.partners ? info.partnerNames.filter(Boolean).slice(0, 3).join(", ") : "";
  const where = [date ? p.heldOn(date) : "", venue ? p.at(venue) : ""].filter(Boolean).join(" ");
  return { heading: p.heading, partners: partners ? p.inAssociation(partners) : "", body: p.body(inc.event ? "{event}" : null) + (where ? `\n${where}` : "") };
}

/** lang: "en", "hi", or "hi+en" for bilingual (first language on top). */
export function buildCertificateText(info: EventInfo, inc: CertInclude, lang = "en") {
  const parts = splitCertLanguage(lang).map((l) => one(info, inc, l));
  const subtitleParts = [inc.organization ? "{organization}" : "", ...parts.map((x) => x.partners).filter(Boolean).slice(0, 1)].filter(Boolean);
  return {
    heading: parts.map((x) => x.heading).join(" · ").slice(0, 80),
    subtitle: subtitleParts.join(" · ").slice(0, 160),
    body: parts.map((x) => x.body).join("\n").slice(0, 400),
  };
}
