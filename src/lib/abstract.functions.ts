import { AI_UNAVAILABLE } from "./ai-service";
import { normalizeText } from "./legacy-hindi";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { abstractBadge, countWords } from "./abstract-rules";

const managerRoles = ["platform_admin", "org_admin", "event_manager"];
const BUCKET = "certificate-assets";

import { levelHasPapers, PAPERS_LOCKED_MESSAGE, readLevel } from "./event-level";
async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

const PUBLISH_FIRST = "Authors cannot open the paper link yet. Publish the event first, then send it.";

export async function requirePaperManager(supabase: any, userId: string, eventId: string) {
  const supabaseAdmin = await admin();
  const [{ data: roles }, { data: contact }, { data: event }] = await Promise.all([
    supabase.from("user_roles").select("role,organization_id").eq("user_id", userId),
    supabase.from("staff_contacts").select("is_active").eq("user_id", userId).maybeSingle(),
    supabaseAdmin.from("events").select("id,title,slug,is_published,organization_id,is_paid,event_level,organizations(name,tier)").eq("id", eventId).maybeSingle(),
  ]);
  const list = (roles ?? []) as { role: string; organization_id: string | null }[];
  const ok = event && contact?.is_active && list.some((r) => r.role === "platform_admin" || (r.organization_id === event.organization_id && managerRoles.includes(r.role)));
  if (!ok) throw new Error("You cannot manage papers for this event.");
  return { supabaseAdmin, event: event! };
}

export async function creditPrice(db: any, col: "abstract_autofill_credits" | "souvenir_credits_per_abstract" | "souvenir_cover_credits", fallback: number): Promise<number> {
  const { data } = await db.from("platform_settings").select(col).eq("id", "global_config").maybeSingle();
  const v = Number(data?.[col]); return Number.isFinite(v) && v >= 0 ? v : fallback;
}

type Settings = { enabled: boolean; deadline: string | null; tracks: string[]; wordLimit: number; allowAiUpload: boolean };

/** Only the call configuration, never abstracts, locked books or billing history. */
export const getPaperSettingsForCopy = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { data: settings, error } = await supabaseAdmin.from("event_paper_settings").select("enabled,tracks,word_limit").eq("event_id", data.eventId).maybeSingle();
    if (error) throw new Error("Paper settings could not be copied.");
    return { enabled: !!settings?.enabled, deadline: "", tracks: Array.isArray(settings?.tracks) ? settings.tracks.map(String).join("\n") : "", wordLimit: settings?.word_limit ?? 300 };
  });
function mapSettings(r: any): Settings {
  return { enabled: !!r?.enabled, deadline: r?.deadline ?? null, tracks: Array.isArray(r?.tracks) ? r.tracks.map(String) : [], wordLimit: r?.word_limit ?? 300, allowAiUpload: r?.allow_ai_upload ?? true };
}
const coAuthor = z.object({ name: z.string().trim().min(1).max(120), affiliation: z.string().trim().max(200).default(""), email: z.string().trim().max(160).default("") });

/* ---------- Public: paper call + submission ---------- */

export const getPaperCall = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ slug: z.string().min(1).max(150) }).parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: ev } = await db.from("events").select("id,title,slug,start_date,venue_name,is_published,organizations(name)").eq("slug", data.slug).eq("is_published", true).maybeSingle();
    if (!ev) return null;
    const { data: s } = await db.from("event_paper_settings").select("*").eq("event_id", ev.id).maybeSingle();
    const settings = mapSettings(s);
    const open = settings.enabled && (!settings.deadline || new Date(settings.deadline) > new Date());
    return { event: { id: ev.id, title: ev.title, slug: ev.slug, startDate: ev.start_date, venue: ev.venue_name, organizationName: (ev.organizations as any)?.name ?? "" }, settings, open };
  });

const submitSchema = z.object({
  eventId: z.string().uuid(),
  title: z.string().trim().min(5).max(300),
  track: z.string().trim().max(120).default(""),
  presentationType: z.enum(["oral", "poster"]),
  abstractText: z.string().trim().min(30).max(6000),
  keywords: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  authorName: z.string().trim().min(2).max(120),
  authorEmail: z.string().trim().email().max(160).transform((v) => v.toLowerCase()),
  authorMobile: z.string().trim().regex(/^\+?[0-9 ]{10,16}$/, "Enter a valid mobile number."),
  authorAffiliation: z.string().trim().max(200).default(""),
  coAuthors: z.array(coAuthor).max(10).default([]),
  figureBase64: z.string().max(4_000_000).optional(),
  figureType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
  figureCaption: z.string().trim().max(300).default(""),
  intakeMode: z.enum(["text", "ai_file"]).default("text"),
});

export const submitAbstract = createServerFn({ method: "POST" })
  .inputValidator((i) => submitSchema.parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: s } = await db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle();
    const settings = mapSettings(s);
    if (!settings.enabled) return { ok: false as const, message: "This event is not accepting abstracts." };
    if (settings.deadline && new Date(settings.deadline) < new Date()) return { ok: false as const, message: "The last date for abstracts has passed." };
    if (countWords(data.abstractText) > settings.wordLimit) return { ok: false as const, message: `Please keep the abstract within ${settings.wordLimit} words.` };
    if (settings.tracks.length && !settings.tracks.includes(data.track)) return { ok: false as const, message: "Please choose a theme." };
    const mobile = data.authorMobile.replace(/\s/g, "");
    const normMobile = mobile.startsWith("+") ? mobile : `+91${mobile.slice(-10)}`;
    // One person, one abstract per event (matched by email or mobile).
    const { data: dup } = await db.from("event_abstracts").select("id,submission_no,abstract_text,status").eq("event_id", data.eventId).or(`author_email.eq.${data.authorEmail},author_mobile.eq.${normMobile}`).limit(5);
    // A paper the organizer listed from the registration sheet (title only) is completed by the author, not refused.
    const waiting = (dup ?? []).find((d) => !d.abstract_text.trim() && EDITABLE.includes(d.status));
    if (dup?.length && !waiting) return { ok: false as const, message: "You have already sent an abstract for this event. Only one is allowed per person. Sign in to edit it before the last date." };
    let figurePath: string | null = null;
    if (data.figureBase64 && data.figureType) {
      figurePath = `papers/${data.eventId}/fig-${crypto.randomUUID()}.${data.figureType.split("/")[1]}`;
      const up = await db.storage.from(BUCKET).upload(figurePath, Buffer.from(data.figureBase64, "base64"), { contentType: data.figureType });
      if (up.error) return { ok: false as const, message: "The picture could not be saved. Please try a smaller one." };
    }
    const year = new Date().getUTCFullYear();
    const { count } = await db.from("event_abstracts").select("id", { count: "exact", head: true }).eq("event_id", data.eventId);
    const b = new Uint8Array(2); crypto.getRandomValues(b);
    const submissionNo = waiting?.submission_no ?? `ABS-${year}-${String((count ?? 0) + 1).padStart(3, "0")}${Array.from(b, (x) => (x % 36).toString(36)).join("").toUpperCase()}`;
    const { error } = waiting ? await db.from("event_abstracts").update({
      title: data.title, track: data.track || null, presentation_type: data.presentationType, abstract_text: data.abstractText, keywords: data.keywords,
      ...(data.authorAffiliation ? { author_affiliation: data.authorAffiliation } : {}), co_authors: data.coAuthors, ...(figurePath ? { figure_path: figurePath } : {}), figure_caption: data.figureCaption || null, intake_mode: data.intakeMode, updated_at: new Date().toISOString(),
    }).eq("id", waiting.id) : await db.from("event_abstracts").insert({
      event_id: data.eventId, submission_no: submissionNo, title: data.title, track: data.track || null, presentation_type: data.presentationType,
      abstract_text: data.abstractText, keywords: data.keywords, author_name: data.authorName, author_email: data.authorEmail, author_mobile: normMobile,
      author_affiliation: data.authorAffiliation || null, co_authors: data.coAuthors, figure_path: figurePath, figure_caption: data.figureCaption || null, intake_mode: data.intakeMode,
    });
    if (error) {
      if (error.code === "23505") return { ok: false as const, message: "You have already sent an abstract with this title." };
      console.error("submitAbstract", error); return { ok: false as const, message: "Your abstract could not be sent. Please try again." };
    }
    try {
      const { sendEmail } = await import("./mail.server");
      await sendEmail(data.authorEmail, `Abstract received: ${submissionNo}`, `<p>Dear ${data.authorName},</p><p>We have received your abstract <b>“${data.title}”</b>.</p><p>Your submission number is <b>${submissionNo}</b>. Keep it safe to check your status.</p>`);
    } catch (e) { console.error("abstract ack email", e); }
    return { ok: true as const, submissionNo };
  });

export const getAbstractStatus = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ submissionNo: z.string().trim().min(5).max(40), email: z.string().trim().email().transform((v) => v.toLowerCase()) }).parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: a } = await db.from("event_abstracts").select("submission_no,title,status,presentation_type,track,created_at,events(title)").eq("submission_no", data.submissionNo.toUpperCase()).eq("author_email", data.email).maybeSingle();
    if (!a) return null;
    return { submissionNo: a.submission_no, title: a.title, status: a.status, presentationType: a.presentation_type, track: a.track, eventTitle: (a.events as any)?.title ?? "", submittedAt: a.created_at };
  });

/* Signed-in author's own abstracts for one event (matched by their verified login email). */
/** Signed-in author's contact from their registration (this event first, else latest), to prefill the abstract form. */
export const getMyAuthorContact = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as any)?.email ?? "").toLowerCase();
    if (!email) return null;
    const db = await admin();
    const { data: rows } = await db.from("participants").select("event_id,name_english,mobile_number,organization_or_school,created_at")
      .eq("email", email).order("created_at", { ascending: false }).limit(20);
    const r = (rows ?? []).find((x) => x.event_id === data.eventId) ?? rows?.[0];
    if (!r) return null;
    return { name: r.name_english ?? "", mobile: r.mobile_number ?? "", organization: r.organization_or_school ?? "" };
  });

export const getMyEventAbstracts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as any)?.email ?? "").toLowerCase();
    if (!email) return [];
    const db = await admin();
    const [{ data: rows }, { data: s }] = await Promise.all([
      db.from("event_abstracts").select("*").eq("event_id", data.eventId).eq("author_email", email).order("created_at", { ascending: false }),
      db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle(),
    ]);
    const open = callOpen(mapSettings(s));
    return (rows ?? []).map((a: any) => ({ submissionNo: a.submission_no as string, title: a.title as string, status: a.status as string, presentationType: a.presentation_type as "oral" | "poster", submittedAt: a.created_at as string, updatedAt: (a.updated_at ?? a.created_at) as string,
      canEdit: open && EDITABLE.includes(a.status),
      fields: { title: a.title as string, track: (a.track ?? "") as string, abstractText: a.abstract_text as string, keywords: (a.keywords ?? []) as string[], authorName: a.author_name as string, authorEmail: a.author_email as string, authorMobile: a.author_mobile as string, authorAffiliation: (a.author_affiliation ?? "") as string, figureCaption: (a.figure_caption ?? "") as string, coAuthors: (a.co_authors ?? []) as { name: string; affiliation: string; email: string }[] } }));
  });

const EDITABLE = ["submitted", "revision_needed"];
function callOpen(s: Settings) { return s.enabled && (!s.deadline || new Date(s.deadline) > new Date()); }

/** The author edits their own abstract until the last date, while it is not yet decided. */
export const updateMyAbstract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    eventId: z.string().uuid(), submissionNo: z.string().min(5).max(40),
    title: z.string().trim().min(5).max(300), track: z.string().trim().max(120).default(""), presentationType: z.enum(["oral", "poster"]),
    abstractText: z.string().trim().min(30).max(6000), keywords: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
    authorAffiliation: z.string().trim().max(200).default(""), coAuthors: z.array(coAuthor).max(10).default([]), figureCaption: z.string().trim().max(300).default(""),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as any)?.email ?? "").toLowerCase();
    const db = await admin();
    const [{ data: a }, { data: s }] = await Promise.all([
      db.from("event_abstracts").select("id,status").eq("event_id", data.eventId).eq("submission_no", data.submissionNo).eq("author_email", email).maybeSingle(),
      db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle(),
    ]);
    if (!a) return { ok: false as const, message: "Abstract not found." };
    const settings = mapSettings(s);
    if (!callOpen(settings)) return { ok: false as const, message: "The last date has passed, so the abstract can no longer be changed." };
    if (!EDITABLE.includes(a.status)) return { ok: false as const, message: "This abstract has already been decided and is locked." };
    if (countWords(data.abstractText) > settings.wordLimit) return { ok: false as const, message: `Please keep the abstract within ${settings.wordLimit} words.` };
    if (settings.tracks.length && !settings.tracks.includes(data.track)) return { ok: false as const, message: "Please choose a theme." };
    const { error } = await db.from("event_abstracts").update({ title: data.title, track: data.track || null, presentation_type: data.presentationType, abstract_text: data.abstractText, keywords: data.keywords,
      author_affiliation: data.authorAffiliation || null, co_authors: data.coAuthors, figure_caption: data.figureCaption || null, status: "submitted", updated_at: new Date().toISOString() } as any).eq("id", a.id);
    if (error) { console.error("updateMyAbstract", error); return { ok: false as const, message: "Could not save. Please try again." }; }
    return { ok: true as const };
  });

/* AI auto-fill from an uploaded PDF or Word text. Cost is paid by the organizer's wallet, never the author. */
export const extractAbstractFromFile = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({
    eventId: z.string().uuid(),
    pdfBase64: z.string().max(8_000_000).optional(),
    text: z.string().max(60_000).optional(),
  }).refine((v) => v.pdfBase64 || (v.text && v.text.trim().length > 50), "Upload a PDF or Word file.").parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const [{ data: s }, { data: ev }] = await Promise.all([
      db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle(),
      db.from("events").select("organization_id,organizations(wallet_balance_credits)").eq("id", data.eventId).maybeSingle(),
    ]);
    const settings = mapSettings(s);
    if (!settings.enabled || !settings.allowAiUpload || !ev) return { ok: false as const, message: "Auto-fill is not available for this event. Please type your details." };
    const balance = Number((ev.organizations as any)?.wallet_balance_credits ?? 0);
    const AI_EXTRACT_COST = await creditPrice(db, "abstract_autofill_credits", 2);
    if (balance < AI_EXTRACT_COST) return { ok: false as const, message: "Auto-fill is not available right now. Please type your details below." };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Paper auto-fill", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const instruction = `Read this research abstract and return ONLY a JSON object with keys: title (string), authors (array of {name, affiliation, email}; first is the main author), abstract (string, the abstract body only, max ${settings.wordLimit} words, no headings), keywords (array of up to 5 strings), figureCaption (string, caption of the first figure/graph if any, else ""). COPY TEXT VERBATIM, character for character: never translate, never transliterate, never rephrase or correct. Documents often mix languages (e.g. Hindi with English words, acronyms like ICT, NEP 2020, names, citations): keep every word in the exact script it was written in — English words stay in Latin letters, Hindi stays in Devanagari. Keep all mathematical equations, formulas, chemical formulas, Greek letters, superscripts/subscripts (use Unicode like x², H₂O), units and special symbols exactly as written; never drop or simplify them. Do not invent anything not in the document.`;
    const content: any[] = [{ type: "text", text: instruction }];
    if (data.pdfBase64) content.push({ type: "file", file: { filename: "abstract.pdf", file_data: `data:application/pdf;base64,${data.pdfBase64}` } });
    else content.push({ type: "text", text: `DOCUMENT:\n${(data.text ?? "").slice(0, 50_000)}` });
    const res = await (await import("./ai-service.server")).observedAiFetch("Paper auto-fill", "https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "google/gemini-3.8-flash", messages: [{ role: "user", content }], response_format: { type: "json_object" } }),
    });
    if (!res.ok) {
      console.error("abstract extract failed", res.status);
      return { ok: false as const, message: AI_UNAVAILABLE };
    }
    const json = await res.json().catch(() => null) as any;
    const raw = String(json?.choices?.[0]?.message?.content ?? "").replace(/^```(json)?|```$/g, "").trim();
    let parsed: any; try { parsed = JSON.parse(raw); } catch { return { ok: false as const, message: "We could not read this file. Please type your details below." }; }
    await (await import("./ai-service.server")).recordAiService("Paper auto-fill", "available");
    if (AI_EXTRACT_COST > 0) await db.rpc("adjust_wallet", { _org: ev.organization_id, _credits: -AI_EXTRACT_COST, _reason: "AI abstract auto-fill", _event: data.eventId });
    const authors = (Array.isArray(parsed.authors) ? parsed.authors : []).map((a: any) => ({ name: String(a?.name ?? "").slice(0, 120), affiliation: String(a?.affiliation ?? "").slice(0, 200), email: String(a?.email ?? "").slice(0, 160) })).filter((a: any) => a.name);
    const fix = (v: unknown) => normalizeText(String(v ?? "")).text;
    return { ok: true as const, fields: {
      title: fix(parsed.title).slice(0, 300), abstract: fix(parsed.abstract).slice(0, 6000),
      keywords: (Array.isArray(parsed.keywords) ? parsed.keywords : []).map((k: any) => String(k).slice(0, 60)).slice(0, 5),
      authors, figureCaption: String(parsed.figureCaption ?? "").slice(0, 300),
    } };
  });

/* ---------- Staff: settings, desk, decisions ---------- */

export const getEventPapers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const [{ data: s }, { data: rows }, { data: people }] = await Promise.all([
      db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle(),
      db.from("event_abstracts").select("*").eq("event_id", data.eventId).order("created_at", { ascending: false }),
      db.from("participants").select("id,email,certificate_id,payment_status,name_english").eq("event_id", data.eventId).limit(20000),
    ]);
    const settings = mapSettings(s);
    // Is the author registered? Linked person first, else the same email in the People list.
    const { registeredAuthor, coAuthorFinder } = await import("./abstract-import");
    // Is a co-author registered too? Same email = yes; same name alone = a suggestion the organizer confirms.
    const inPeople = coAuthorFinder(people ?? []);
    const list = await Promise.all((rows ?? []).map(async (r: any) => {
      const fig = r.figure_path ? (await db.storage.from(BUCKET).createSignedUrl(r.figure_path, 3600)).data?.signedUrl ?? null : null;
      const a = { id: r.id as string, submissionNo: r.submission_no as string, title: r.title as string, track: r.track as string | null, presentationType: r.presentation_type as string,
        abstractText: r.abstract_text as string, keywords: (r.keywords ?? []) as string[], authorName: r.author_name as string, authorEmail: r.author_email as string, authorMobile: r.author_mobile as string,
        authorAffiliation: r.author_affiliation as string | null, figureUrl: fig, hasFigure: !!r.figure_path,
        coAuthors: ((r.co_authors ?? []) as { name: string; affiliation?: string; email?: string }[]).map((c) => { const m = inPeople(c); return { name: c.name, affiliation: c.affiliation ?? "", email: c.email ?? "", registrationId: m?.registrationId ?? null, sure: !!m?.sure }; }),
        figureCaption: r.figure_caption as string | null, intakeMode: r.intake_mode as string, status: r.status as string, inSouvenir: r.in_souvenir as boolean, organizerNote: r.organizer_note as string | null,
        participantId: r.participant_id as string | null, sourceLink: (r.source_link ?? null) as string | null, ...registeredAuthor({ participantId: r.participant_id, email: r.author_email }, people ?? []), createdAt: r.created_at as string };
      return { ...a, badge: abstractBadge({ ...a, wordLimit: settings.wordLimit }) };
    }));
    return { event: { id: event.id, title: event.title, slug: event.slug, published: event.is_published, isPaid: event.is_paid, level: readLevel(event.event_level), organizationId: event.organization_id, organizationName: event.organizations?.name ?? "Organization", tier: String(event.organizations?.tier ?? "free_community") }, papersAllowed: levelHasPapers(event.event_level), settings, callOpen: callOpen(settings), abstracts: list, autofillCredits: await creditPrice(db, "abstract_autofill_credits", 2) };
  });

export const savePaperSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), enabled: z.boolean(), deadline: z.string().nullable(), tracks: z.array(z.string().trim().min(1).max(120)).max(30), wordLimit: z.number().int().min(100).max(1000), allowAiUpload: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.enabled && !data.deadline) throw new Error("Please choose the last date for abstracts.");
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    // A Standard event has no paper call; turning one off is always allowed.
    if (data.enabled && !levelHasPapers(event.event_level)) throw new Error(PAPERS_LOCKED_MESSAGE);
    const { error } = await db.from("event_paper_settings").upsert({ event_id: data.eventId, enabled: data.enabled, deadline: data.deadline || null, tracks: data.tracks, word_limit: data.wordLimit, allow_ai_upload: data.allowAiUpload });
    if (error) throw new Error("Settings could not be saved.");
    return { ok: true as const };
  });

const STATUS_TEXT: Record<string, string> = {
  accepted_oral: "accepted for oral presentation", accepted_poster: "accepted for poster presentation",
  revision_needed: "needs a small correction", rejected: "not selected this time",
};

export const updateAbstract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    eventId: z.string().uuid(), id: z.string().uuid(),
    status: z.enum(["submitted", "accepted_oral", "accepted_poster", "revision_needed", "rejected"]).optional(),
    inSouvenir: z.boolean().optional(), note: z.string().trim().max(1000).optional(),
    edit: z.object({ authorName: z.string().trim().min(2).max(120).optional(), title: z.string().trim().min(5).max(300), abstractText: z.string().trim().min(30).max(6000), authorAffiliation: z.string().trim().max(200), figureCaption: z.string().trim().max(300), keywords: z.array(z.string().trim().min(1).max(60)).max(8), coAuthors: z.array(coAuthor).max(10) }).optional(),
    notify: z.boolean().default(true),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { data: a } = await db.from("event_abstracts").select("*").eq("id", data.id).eq("event_id", data.eventId).maybeSingle();
    if (!a) throw new Error("Abstract not found.");
    const patch: any = {};
    if (data.status) { patch.status = data.status; patch.decided_at = new Date().toISOString(); patch.decided_by = context.userId; if (data.status.startsWith("accepted")) patch.presentation_type = data.status === "accepted_oral" ? "oral" : "poster"; }
    if (data.inSouvenir !== undefined) patch.in_souvenir = data.inSouvenir;
    if (data.note !== undefined) patch.organizer_note = data.note || null;
    if (data.edit) Object.assign(patch, { title: data.edit.title, abstract_text: data.edit.abstractText, author_affiliation: data.edit.authorAffiliation || null, figure_caption: data.edit.figureCaption || null, keywords: data.edit.keywords, co_authors: data.edit.coAuthors, ...(data.edit.authorName ? { author_name: data.edit.authorName } : {}) });
    const { error } = await db.from("event_abstracts").update(patch as any).eq("id", data.id);
    if (error) throw new Error("Could not save.");
    // Registered co-authors follow the paper: linked when it is edited or accepted, released when it is not selected.
    if (data.edit || data.status) await (await import("./paper-link.server")).linkCoAuthors(db, data.eventId,
      { title: data.edit?.title ?? a.title, coAuthors: (data.status ?? a.status) === "rejected" ? [] : data.edit?.coAuthors ?? a.co_authors }, { title: a.title, coAuthors: a.co_authors });
    if (a.participant_id && (data.edit?.title)) await db.from("participants").update({ role_detail: data.edit.title }).eq("id", a.participant_id);
    let emailed = false;
    if (data.status && data.notify && STATUS_TEXT[data.status]) {
      try {
        const { sendEmail } = await import("./mail.server");
        const note = data.note ? `<p><b>Note from the organizer:</b> ${data.note.replace(/</g, "&lt;")}</p>` : "";
        await sendEmail(a.author_email, `${event.title}: your abstract ${a.submission_no}`, `<p>Dear ${a.author_name},</p><p>Your abstract <b>“${data.edit?.title ?? a.title}”</b> (${a.submission_no}) has been <b>${STATUS_TEXT[data.status]}</b> for <b>${event.title}</b>.</p>${note}<p>Thank you.</p>`);
        emailed = true;
      } catch (e) { console.error("abstract decision email", e); }
    }
    await db.from("audit_logs").insert({ action: "abstract_updated", event_id: data.eventId, organization_id: event.organization_id, performed_by: context.userId, metadata: { id: data.id, ...patch } as any });
    return { ok: true as const, emailed };
  });

/* Removes a paper entered by mistake. The person stays in People; a book already published keeps its frozen copy. */
export const deleteAbstract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { data: a } = await db.from("event_abstracts").select("id,title,submission_no,author_email,co_authors").eq("id", data.id).eq("event_id", data.eventId).maybeSingle();
    if (!a) throw new Error("Paper not found.");
    const { error } = await db.from("event_abstracts").delete().eq("id", data.id).eq("event_id", data.eventId);
    if (error) throw new Error("Could not delete this paper.");
    // Registered co-authors linked through this paper go back to plain participants.
    await (await import("./paper-link.server")).linkCoAuthors(db, data.eventId, { title: a.title, coAuthors: [] }, { title: a.title, coAuthors: a.co_authors });
    await db.from("audit_logs").insert({ action: "abstract_deleted", event_id: data.eventId, organization_id: event.organization_id, performed_by: context.userId, metadata: { id: a.id, submissionNo: a.submission_no, title: a.title, authorEmail: a.author_email } as any });
    return { ok: true as const };
  });

/* Adds an accepted author to the event roster as a presenter; the paper title becomes the certificate citation. */
export const addAbstractToRoster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { data: a } = await db.from("event_abstracts").select("*").eq("id", data.id).eq("event_id", data.eventId).maybeSingle();
    if (!a) throw new Error("Abstract not found.");
    if (!a.status.startsWith("accepted")) return { ok: false as const, message: "Accept the abstract first." };
    const { data: existing } = await db.from("participants").select("id,certificate_id").eq("event_id", data.eventId).or(`email.eq.${a.author_email},mobile_number.eq.${a.author_mobile}`).limit(1).maybeSingle();
    let pid = existing?.id as string | undefined; let regId = existing?.certificate_id as string | undefined;
    if (pid) {
      await db.from("participants").update({ participant_role: "presenter", role_detail: a.title, certificate_enabled: true }).eq("id", pid);
    } else {
      const b = new Uint8Array(5); crypto.getRandomValues(b);
      regId = `CGM-${new Date().getUTCFullYear()}-${Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").toUpperCase().slice(0, 9)}`;
      const { data: ins, error } = await db.from("participants").insert({
        event_id: data.eventId, certificate_id: regId, name_english: a.author_name, mobile_number: a.author_mobile, email: a.author_email,
        organization_or_school: a.author_affiliation, user_type: "delegate", registration_source: "manual", participant_role: "presenter", role_detail: a.title, certificate_enabled: true,
        payment_status: event.is_paid ? "pending" : "not_required",
      } as any).select("id").single();
      if (error || !ins) { console.error("addAbstractToRoster", error); return { ok: false as const, message: "Could not add to the list." }; }
      pid = ins.id;
    }
    await db.from("event_abstracts").update({ participant_id: pid }).eq("id", a.id);
    return { ok: true as const, registrationId: regId!, existed: !!existing };
  });

/* ---------- Staff: papers received outside the app (email, Google Form) + invites ---------- */

const staffPaper = z.object({
  title: z.string().trim().min(5).max(300), track: z.string().trim().max(120).default(""), presentationType: z.enum(["oral", "poster"]).default("oral"),
  // Empty abstract = the paper is listed and waits for the author's file.
  abstractText: z.string().trim().max(6000).default("").refine((v) => v.length === 0 || v.length >= 30), keywords: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  authorName: z.string().trim().min(2).max(120), authorEmail: z.string().trim().email().max(160).transform((v) => v.toLowerCase()),
  authorMobile: z.string().trim().regex(/^\+[1-9]\d{7,14}$/), authorAffiliation: z.string().trim().max(200).default(""),
  coAuthors: z.array(coAuthor).max(10).default([]), fromFile: z.boolean().default(false),
  link: z.string().trim().max(500).regex(/^(https?:\/\/\S+)?$/).default(""),
});

/** The organizer adds papers on the authors' behalf (one typed in, or many from a spreadsheet). The last date does not apply to the organizer. */
export const addPapersByStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), notify: z.boolean().default(false), rows: z.array(staffPaper).min(1).max(300) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    if (!levelHasPapers(event.event_level)) throw new Error(PAPERS_LOCKED_MESSAGE);
    const { data: have } = await db.from("event_abstracts").select("id,submission_no,author_email,title,abstract_text").eq("event_id", data.eventId).limit(5000);
    const { sortPapers } = await import("./abstract-import");
    const { fresh, fill, skipped } = sortPapers(data.rows, have ?? []);
    const skippedNames = skipped.map((x) => x.name); const reasons = skipped.map((x) => x.reason);
    const year = new Date().getUTCFullYear(); const base = have?.length ?? 0;
    // Papers that were waiting for their abstract are completed in place and keep their number.
    let filled = 0; const linked: { title: string; coAuthors: unknown }[] = [];
    for (const { id, row: r } of fill) {
      const { error } = await db.from("event_abstracts").update({ title: r.title, abstract_text: r.abstractText, keywords: r.keywords, co_authors: r.coAuthors, ...(r.track ? { track: r.track } : {}), ...(r.authorAffiliation ? { author_affiliation: r.authorAffiliation } : {}), ...(r.link ? { source_link: r.link } : {}), intake_mode: r.fromFile ? "ai_file" : "text", updated_at: new Date().toISOString() }).eq("id", id);
      if (error) { console.error("addPapersByStaff fill", error); skippedNames.push(r.authorName); reasons.push(`${r.authorName}: could not be saved.`); } else { filled++; linked.push({ title: r.title, coAuthors: r.coAuthors }); }
    }
    const records = fresh.map((r, i) => {
      const b = new Uint8Array(2); crypto.getRandomValues(b);
      return {
        event_id: data.eventId, submission_no: `ABS-${year}-${String(base + i + 1).padStart(3, "0")}${Array.from(b, (x) => (x % 36).toString(36)).join("").toUpperCase()}`,
        title: r.title, track: r.track || null, presentation_type: r.presentationType, abstract_text: r.abstractText, keywords: r.keywords,
        author_name: r.authorName, author_email: r.authorEmail, author_mobile: r.authorMobile, author_affiliation: r.authorAffiliation || null,
        co_authors: r.coAuthors, intake_mode: r.fromFile ? "ai_file" : "text", source_link: r.link || null,
      };
    });
    const added: typeof records = [];
    for (let i = 0; i < records.length; i += 100) {
      const chunk = records.slice(i, i + 100);
      const { error } = await db.from("event_abstracts").insert(chunk);
      if (!error) { added.push(...chunk); continue; }
      // One bad row must not lose the rest: retry this group one by one.
      for (const rec of chunk) {
        const one = await db.from("event_abstracts").insert(rec);
        if (one.error) { console.error("addPapersByStaff", one.error); skippedNames.push(rec.author_name); reasons.push(`${rec.author_name}: ${one.error.code === "23505" ? "this paper is already here." : "could not be saved."}`); } else added.push(rec);
      }
    }
    // Co-authors who are registered get this paper on their own certificate.
    linked.push(...added.map((r) => ({ title: r.title, coAuthors: r.co_authors as unknown })));
    const withCo = linked.filter((x) => Array.isArray(x.coAuthors) && x.coAuthors.length > 0);
    if (withCo.length) { const { linkCoAuthors } = await import("./paper-link.server"); for (const x of withCo) await linkCoAuthors(db, data.eventId, x); }
    if (data.notify && added.length <= 25) {
      const { sendEmail, escapeHtml } = await import("./mail.server");
      for (const a of added) {
        await sendEmail(a.author_email, `Abstract received: ${a.submission_no}`, `<p>Dear ${escapeHtml(a.author_name)},</p><p>Your abstract <b>“${escapeHtml(a.title)}”</b> has been recorded for <b>${escapeHtml(event.title)}</b>.</p><p>Your submission number is <b>${a.submission_no}</b>. Keep it safe to check your status.</p>`).catch(() => false);
      }
    }
    if (added.length || filled) await db.from("audit_logs").insert({ action: "abstracts_added_by_staff", event_id: data.eventId, organization_id: event.organization_id, performed_by: context.userId, metadata: { added: added.length, filled, skipped: skippedNames.length } });
    return { ok: true as const, added: added.length, filled, skipped: skippedNames.length, skippedNames: skippedNames.slice(0, 10), reasons: reasons.slice(0, 10), numbers: added.map((a) => a.submission_no) };
  });

/** The organizer confirms that a co-author and a person in the People list with the same name are one person. */
export const linkCoAuthor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), id: z.string().uuid(), index: z.number().int().min(0).max(9) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const [{ data: a }, { data: people }] = await Promise.all([
      db.from("event_abstracts").select("title,status,co_authors").eq("id", data.id).eq("event_id", data.eventId).maybeSingle(),
      db.from("participants").select("email,certificate_id,name_english").eq("event_id", data.eventId).limit(20000),
    ]);
    const saved: unknown = a?.co_authors;
    const list = (Array.isArray(saved) ? saved : []) as { name: string; affiliation?: string; email?: string }[];
    const c = list[data.index];
    const hit = c ? (await import("./abstract-import")).coAuthorFinder(people ?? [])(c) : null;
    if (!a || !c || !hit) return { ok: false as const, message: "This person could not be matched. Add their email with Edit." };
    const next = list.map((x, j) => (j === data.index ? { name: x.name, affiliation: x.affiliation ?? "", email: hit.email } : x));
    const { error } = await db.from("event_abstracts").update({ co_authors: next, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) return { ok: false as const, message: "Could not save. Please try again." };
    if (a.status !== "rejected") await (await import("./paper-link.server")).linkCoAuthors(db, data.eventId, { title: a.title, coAuthors: next });
    return { ok: true as const };
  });

async function inviteTargets(db: Awaited<ReturnType<typeof admin>>, eventId: string) {
  const [{ data: s }, { data: people }, { data: papers }] = await Promise.all([
    db.from("event_paper_settings").select("*").eq("event_id", eventId).maybeSingle(),
    db.from("participants").select("name_english,email,certificate_id").eq("event_id", eventId).limit(5000),
    db.from("event_abstracts").select("author_email").eq("event_id", eventId).neq("abstract_text", "").limit(5000),
  ]);
  const settings = mapSettings(s);
  const { paperInviteList } = await import("./abstract-import");
  return { settings, open: callOpen(settings), list: paperInviteList(people ?? [], (papers ?? []).map((p) => p.author_email)) };
}

/** For the Invite menu: is the paper call open, and how many registered people have not sent a paper yet. */
export const getPaperInvite = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const t = await inviteTargets(db, data.eventId);
    return { open: t.open, published: event.is_published, slug: event.slug, title: event.title, deadline: t.settings.deadline, pending: t.list.length };
  });

/** Emails the paper link to registered people who have not sent a paper yet. */
export const sendPaperInvites = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const t = await inviteTargets(db, data.eventId);
    if (!event.is_published) return { ok: false as const, message: PUBLISH_FIRST };
    if (!t.open) return { ok: false as const, message: "Paper submission is closed for this event." };
    if (!t.list.length) return { ok: true as const, message: "Everyone registered has already sent a paper — no email sent." };
    const origin = new URL(getRequest().url).origin;
    const last = t.settings.deadline ? new Date(t.settings.deadline).toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" }) : "";
    const { sendEmail, escapeHtml } = await import("./mail.server");
    let sent = 0, failed = 0;
    for (const p of t.list.slice(0, 500)) {
      const link = `${origin}/events/${event.slug}/abstract?rid=${encodeURIComponent(p.registrationId)}`;
      const ok = await sendEmail(p.email, `${event.title}: send your abstract`,
        `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Hello ${escapeHtml(p.name)},</h1><p>You are registered for <b>${escapeHtml(event.title)}</b>. If you wish to present a paper or poster, please send your abstract${last ? ` by <b>${last}</b>` : ""}.</p><p><a href="${link}" style="display:inline-block;background:#17674f;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">Send my abstract</a></p><p style="color:#555;font-size:13px">No sign-in needed. Your name and institution are already filled in. You can type the abstract or upload a Word file.</p></div>`).catch(() => false);
      if (ok) sent++; else failed++;
    }
    await db.from("audit_logs").insert({ action: "paper_invites_sent", event_id: data.eventId, organization_id: event.organization_id, performed_by: context.userId, metadata: { sent, failed } });
    return { ok: failed === 0, message: `Paper invite emailed to ${sent} ${sent === 1 ? "person" : "people"}${failed ? `; ${failed} could not be sent` : ""}.` };
  });

/** Asks one listed author (title known, abstract not yet received) to send their abstract through the paper link. */
export const requestPaperFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const [{ data: a }, { data: s }] = await Promise.all([
      db.from("event_abstracts").select("title,author_name,author_email,participant_id,participants(certificate_id)").eq("id", data.id).eq("event_id", data.eventId).maybeSingle(),
      db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle(),
    ]);
    if (!a) return { ok: false as const, message: "Paper not found." };
    if (!event.is_published) return { ok: false as const, message: PUBLISH_FIRST };
    const settings = mapSettings(s);
    if (!callOpen(settings)) return { ok: false as const, message: "Online paper submission is off or its last date has passed. Open it in Rules, or attach the file yourself." };
    if (a.author_email.endsWith("@spot.cergema.local")) return { ok: false as const, message: "This author has no email address." };
    const rid = (a.participants as { certificate_id?: string } | null)?.certificate_id;
    const link = `${new URL(getRequest().url).origin}/events/${event.slug}/abstract${rid ? `?rid=${encodeURIComponent(rid)}` : ""}`;
    const last = settings.deadline ? new Date(settings.deadline).toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" }) : "";
    const { sendEmail, escapeHtml } = await import("./mail.server");
    const known = a.title.startsWith("Title awaited") ? "" : ` for your paper <b>“${escapeHtml(a.title)}”</b>`;
    const ok = await sendEmail(a.author_email, `${event.title}: please send your abstract`,
      `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Hello ${escapeHtml(a.author_name)},</h1><p>We have your registration for <b>${escapeHtml(event.title)}</b>, but not yet the abstract${known}. Please send it${last ? ` by <b>${last}</b>` : ""}.</p><p><a href="${link}" style="display:inline-block;background:#17674f;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">Send my abstract</a></p><p style="color:#555;font-size:13px">No sign-in needed. Use the same email address (${escapeHtml(a.author_email)}). You can type the abstract or upload a Word file.</p></div>`).catch(() => false);
    return ok ? { ok: true as const, message: `Request emailed to ${a.author_name}.` } : { ok: false as const, message: "The email could not be sent. Please try again." };
  });

/** From an invite link: the registered person's name and institution, so they need not type them again. */
export const getAuthorPrefill = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), registrationId: z.string().trim().min(6).max(40) }).parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: p } = await db.from("participants").select("id,name_english,organization_or_school").eq("event_id", data.eventId).eq("certificate_id", data.registrationId.toUpperCase()).maybeSingle();
    if (!p) return null;
    // A paper already listed for this person (title from the registration sheet) is offered as the starting title.
    const { data: paper } = await db.from("event_abstracts").select("title,abstract_text").eq("event_id", data.eventId).eq("participant_id", p.id).limit(1).maybeSingle();
    const title = paper && !paper.abstract_text.trim() && !paper.title.startsWith("Title awaited") ? paper.title : "";
    return { name: p.name_english ?? "", organization: p.organization_or_school ?? "", title };
  });
