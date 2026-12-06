// Papers that come with a person's registration (a sheet row, or the organizer marking someone as a presenter).
// One place, so every way of adding people creates the same linked paper and never a second one.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type PersonPaper = {
  participantId: string; name: string; email: string; mobile: string; affiliation: string | null;
  title: string; titleAwaited?: boolean; track?: string; presentationType?: "oral" | "poster"; abstractText?: string; link?: string;
  /** People who were already in the list: their certificate role is changed only if it is still the plain one. */
  setRole?: boolean;
};

export async function createPapersForPeople(db: SupabaseClient<Database>, eventId: string, items: PersonPaper[]): Promise<number> {
  if (!items.length) return 0;
  const { data: have } = await db.from("event_abstracts").select("author_email,participant_id").eq("event_id", eventId).limit(5000);
  const emails = new Set((have ?? []).map((h) => h.author_email.toLowerCase()));
  const linked = new Set((have ?? []).map((h) => h.participant_id).filter(Boolean));
  const fresh = items.filter((p) => {
    const email = p.email.toLowerCase();
    if (emails.has(email) || linked.has(p.participantId)) return false;
    emails.add(email); return true;
  });
  const year = new Date().getUTCFullYear(); const base = have?.length ?? 0;
  const records = fresh.map((p, i) => {
    const b = new Uint8Array(2); crypto.getRandomValues(b);
    return {
      event_id: eventId, submission_no: `ABS-${year}-${String(base + i + 1).padStart(3, "0")}${Array.from(b, (x) => (x % 36).toString(36)).join("").toUpperCase()}`,
      title: p.title, track: p.track || null, presentation_type: p.presentationType ?? "oral", abstract_text: p.abstractText ?? "", keywords: [],
      author_name: p.name, author_email: p.email.toLowerCase(), author_mobile: p.mobile, author_affiliation: p.affiliation || null,
      co_authors: [], intake_mode: "text", participant_id: p.participantId, source_link: p.link || null,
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
