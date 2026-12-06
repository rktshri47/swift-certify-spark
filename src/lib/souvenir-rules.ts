// Browser-safe rules for the souvenir book: which cover is shown, how a message page prints,
// how many pages come before the contents, and who is suggested for a message.
import { nameKey } from "@/lib/abstract-import";

export type CoverKind = "designed" | "art" | "own";
export const COVER_STYLES = [
  { id: "classic", label: "Classic", brief: "classic academic, elegant, restrained ornament, deep rich colours" },
  { id: "modern", label: "Modern", brief: "modern, clean geometric shapes, bold but calm colours" },
  { id: "heritage", label: "Heritage", brief: "Indian heritage, traditional motifs and patterns, warm festive colours" },
  { id: "science", label: "Science", brief: "science and technology, abstract networks and light, cool colours" },
] as const;
export type CoverStyle = (typeof COVER_STYLES)[number]["id"];

/** The cover the book prints. A chosen kind whose picture is missing falls back to the simple designed cover. */
export function coverKind(c: { coverMode?: CoverKind | null | undefined; coverRef?: string | null | undefined; coverArtRef?: string | null | undefined }): CoverKind {
  const want = c.coverMode ?? (c.coverRef ? "own" : "designed");
  if (want === "own") return c.coverRef ? "own" : "designed";
  if (want === "art") return c.coverArtRef ? "art" : "designed";
  return "designed";
}

/** A signed letter, once attached, always replaces the typed draft of that message. */
export function messageFace(m: { kind: string; imageRef?: string | null | undefined }): "letter" | "missing" | "text" {
  if (m.imageRef) return "letter";
  return m.kind === "letterhead" ? "missing" : "text";
}

type Paged = { messages: unknown[]; committee: { names: string }[]; inserts?: { place: string; imageRef?: string | null }[] | undefined; backCover?: { mode: string; imageRef?: string | null } | undefined };
export const frontInserts = <T extends { place: string; imageRef?: string | null }>(list: T[] | undefined) => (list ?? []).filter((i) => i.place === "front" && i.imageRef);
export const endInserts = <T extends { place: string; imageRef?: string | null }>(list: T[] | undefined) => (list ?? []).filter((i) => i.place !== "front" && i.imageRef);
export const hasBackCover = (c: Paged) => c.backCover?.mode === "designed" || (c.backCover?.mode === "own" && !!c.backCover.imageRef);

/** Pages before the contents: cover, every message, the committee page if any, and extra pages placed at the front. */
export function frontPageCount(c: Paged): number {
  return 1 + c.messages.length + (c.committee.some((g) => g.names.trim()) ? 1 : 0) + frontInserts(c.inserts).length;
}

/** "15–17 March 2026", "30 March – 2 April 2026", or one date when the event is a single day. */
export function dateRange(start: string | null | undefined, end?: string | null): string {
  if (!start) return "";
  const a = new Date(start); if (Number.isNaN(a.getTime())) return "";
  const b = end ? new Date(end) : a;
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...o });
  const full = f(a, { day: "numeric", month: "long", year: "numeric" });
  if (Number.isNaN(b.getTime()) || f(b, { day: "numeric", month: "long", year: "numeric" }) === full || b < a) return full;
  const sameYear = f(a, { year: "numeric" }) === f(b, { year: "numeric" });
  const sameMonth = sameYear && f(a, { month: "long" }) === f(b, { month: "long" });
  const endFull = f(b, { day: "numeric", month: "long", year: "numeric" });
  if (sameMonth) return `${f(a, { day: "numeric" })}–${endFull}`;
  return `${f(a, sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" })} – ${endFull}`;
}

const SENIOR = /patron|chief|president|chair|principal|director|vice|chancellor|dean|conven|secretar|guest|head|संरक्षक|अध्यक्ष|प्राचार्य|निदेशक|कुलपति|संयोजक|सचिव|अतिथि/i;
export type Dignitary = { name: string; designation: string; photoRef: string | null };

/** People already named in event settings who usually write a message; never anyone who already has one. */
export function suggestDignitaries(committee: { group: string; names: string }[], speakers: { name?: string; role?: string; photo?: string | null }[], already: string[]): Dignitary[] {
  const seen = new Set(already.map(nameKey).filter(Boolean)); const out: Dignitary[] = [];
  const add = (name: string, designation: string, photoRef: string | null) => {
    const k = nameKey(name); if (!k || seen.has(k) || out.length >= 12) return;
    seen.add(k); out.push({ name: name.trim(), designation: designation.trim(), photoRef });
  };
  for (const g of committee) {
    const single = g.group.trim().replace(/s$/i, "");
    for (const line of g.names.split("\n")) {
      const [name = "", ...rest] = line.split(","); const own = rest.join(",").trim();
      if (!name.trim() || !(SENIOR.test(g.group) || SENIOR.test(own))) continue;
      add(name, own || single, null);
    }
  }
  for (const s of speakers) if (s.name) add(s.name, s.role ?? "", s.photo?.startsWith("asset:") ? s.photo : null);
  return out;
}
