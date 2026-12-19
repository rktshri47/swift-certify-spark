// Papers that come with a person's registration (a sheet row, or the organizer marking someone as a presenter).
// One place, so every way of adding people creates the same linked paper and never a second one.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { levelHasPapers } from "./event-level";

export type PersonPaper = {
  participantId: string; name: string; email: string; mobile: string; affiliation: string | null;
  title: string; titleAwaited?: boolean; track?: string; presentationType?: "oral" | "poster"; abstractText?: string; link?: string; coAuthors?: string[];
  /** People who were already in the list: their certificate role is changed only if it is still the plain one. */
  setRole?: boolean;
};

export async function createPapersForPeople(db: SupabaseClient<Database>, eventId: string, items: PersonPaper[]): Promise<number> {
  if (!items.length) return 0;
  // A Standard event keeps the title on the person's certificate only; the paper list belongs to Conference Pro.
  const { data: ev } = await db.from("events").select("event_level").eq("id", eventId).maybeSingle();
  if (!levelHasPapers(ev?.event_level)) return 0;
  const { data: have } = await db.from("event_abstracts").select("author_email,participant_id").eq("event_id", eventId).limit(5000);
  const emails = new Set((have ?? []).map((h) => h.author_email.toLowerCase()).filter(Boolean));
  const linked = new Set((have ?? []).map((h) => h.participant_id).filter(Boolean));
  const fresh = items.filter((p) => {
    const email = p.email.toLowerCase();
    if ((email && emails.has(email)) || linked.has(p.participantId)) return false;
    if (email) emails.add(email);
    linked.add(p.participantId); return true;
  });
  const year = new Date().getUTCFullYear(); const base = have?.length ?? 0;
  const records = fresh.map((p, i) => {
    const b = new Uint8Array(2); crypto.getRandomValues(b);
    return {
      event_id: eventId, submission_no: `ABS-${year}-${String(base + i + 1).padStart(3, "0")}${Array.from(b, (x) => (x % 36).toString(36)).join("").toUpperCase()}`,
      title: p.title, track: p.track || null, presentation_type: p.presentationType ?? "oral", abstract_text: p.abstractText ?? "", keywords: [],
      author_name: p.name, author_email: p.email.toLowerCase(), author_mobile: p.mobile, author_affiliation: p.affiliation || null,
      co_authors: (p.coAuthors ?? []).slice(0, 10).map((name) => ({ name, affiliation: "", email: "" })), intake_mode: "text", participant_id: p.participantId, source_link: p.link || null,
    };
  });
  const done = new Set<string>();
  for (let i = 0; i < records.length; i += 100) {
    const chunk = records.slice(i, i + 100);
    const { error } = await db.from("event_abstracts").insert(chunk);
    if (!error) { chunk.forEach((r) => done.add(r.participant_id)); continue; }
    for (const rec of chunk) {
      const one = await db.from("event_abstracts").insert(rec);
      if (one.error) console.error("createPapersForPeople", one.error); else done.add(rec.participant_id);
    }
  }
  const roles = fresh.filter((p) => p.setRole && done.has(p.participantId));
  for (let i = 0; i < roles.length; i += 20) {
    await Promise.all(roles.slice(i, i + 20).map((p) => db.from("participants").update({ participant_role: "presenter", role_detail: p.titleAwaited ? null : p.title.slice(0, 200) })
      .eq("id", p.participantId).eq("participant_role", "participant").is("certificate_issued_at", null)));
  }
  return done.size;
}

type PaperPeople = { title: string; coAuthors: unknown };
const coList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const coMails = (p?: PaperPeople) => [...new Set(coList(p?.coAuthors).map((c) => String((c as { email?: string })?.email ?? "").trim().toLowerCase()).filter((e) => /^[^@\s,()"]+@[^@\s,()"]+$/.test(e)))];

/** Registered co-authors (same email only) get the co-author line on their own certificate. A role the organizer set, or a
 * certificate already issued, is never touched; a co-author taken off the paper goes back to a plain participant. */
export async function linkCoAuthors(db: SupabaseClient<Database>, eventId: string, now: PaperPeople, was?: PaperPeople): Promise<void> {
  const keep = now.title.startsWith("Title awaited") ? [] : coMails(now); const gone = coMails(was).filter((e) => !keep.includes(e));
  const title = now.title.slice(0, 200); const oldTitle = (was?.title ?? now.title).slice(0, 200);
  const open = () => db.from("participants");
  if (gone.length) await open().update({ participant_role: "participant", role_detail: null }).eq("event_id", eventId).in("email", gone).eq("participant_role", "co_author").eq("role_detail", oldTitle).is("certificate_issued_at", null);
  if (!keep.length) return;
  await open().update({ participant_role: "co_author", role_detail: title }).eq("event_id", eventId).in("email", keep).eq("participant_role", "participant").is("certificate_issued_at", null);
  if (oldTitle !== title) await open().update({ role_detail: title }).eq("event_id", eventId).in("email", keep).eq("participant_role", "co_author").eq("role_detail", oldTitle).is("certificate_issued_at", null);
}

/** The other authors named on a presenter's or co-author's certificate. Only a paper with the very title on the certificate counts. */
export async function certificatePartners(db: SupabaseClient<Database>, p: { id: string; event_id: string; name_english: string; email: string; participant_role: string; role_detail: string | null }): Promise<string[]> {
  const detail = (p.role_detail ?? "").trim().toLowerCase();
  if (!detail || (p.participant_role !== "presenter" && p.participant_role !== "co_author")) return [];
  const papers = () => db.from("event_abstracts").select("title,author_name,author_email,co_authors").eq("event_id", p.event_id).neq("status", "rejected");
  const newest = { ascending: false };
  let rows = (p.participant_role === "presenter"
    ? await papers().eq("participant_id", p.id).order("created_at", newest).limit(20)
    : await papers().eq("title", (p.role_detail ?? "").trim()).order("created_at", newest).limit(20)).data ?? [];
  if (!rows.length && p.participant_role === "presenter" && p.email) rows = (await papers().eq("author_email", p.email.toLowerCase()).order("created_at", newest).limit(20)).data ?? [];
  const paper = rows.find((r) => r.title.trim().slice(0, 200).toLowerCase() === detail);
  if (!paper) return [];
  const { paperPartners } = await import("./abstract-import");
  return paperPartners({ name: p.name_english, email: p.email }, { authorName: paper.author_name, authorEmail: paper.author_email, coAuthors: coList(paper.co_authors).map((c) => ({ name: String((c as { name?: string })?.name ?? "") })) });
}
