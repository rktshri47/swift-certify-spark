import { normalizeText } from "./legacy-hindi";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { abstractBadge, countWords } from "./abstract-rules";

const managerRoles = ["platform_admin", "org_admin", "event_manager"];
const BUCKET = "certificate-assets";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export async function requirePaperManager(supabase: any, userId: string, eventId: string) {
  const supabaseAdmin = await admin();
  const [{ data: roles }, { data: contact }, { data: event }] = await Promise.all([
    supabase.from("user_roles").select("role,organization_id").eq("user_id", userId),
    supabase.from("staff_contacts").select("is_active").eq("user_id", userId).maybeSingle(),
    supabaseAdmin.from("events").select("id,title,slug,organization_id,is_paid").eq("id", eventId).maybeSingle(),
  ]);
  const list = (roles ?? []) as { role: string; organization_id: string | null }[];
  const ok = event && contact?.is_active && list.some((r) => r.role === "platform_admin" || (r.organization_id === event.organization_id && managerRoles.includes(r.role)));
  if (!ok) throw new Error("You cannot manage papers for this event.");
  return { supabaseAdmin, event: event! };
}

export async function creditPrice(db: any, col: "abstract_autofill_credits" | "souvenir_credits_per_abstract", fallback: number): Promise<number> {
  const { data } = await db.from("platform_settings").select(col).eq("id", "global_config").maybeSingle();
  const v = Number(data?.[col]); return Number.isFinite(v) && v >= 0 ? v : fallback;
}

type Settings = { enabled: boolean; deadline: string | null; tracks: string[]; wordLimit: number; allowAiUpload: boolean };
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
    const { data: dup } = await db.from("event_abstracts").select("id").eq("event_id", data.eventId).or(`author_email.eq.${data.authorEmail},author_mobile.eq.${normMobile}`).limit(1);
    if (dup?.length) return { ok: false as const, message: "You have already sent an abstract for this event. Only one is allowed per person. Sign in to edit it before the last date." };
    let figurePath: string | null = null;
    if (data.figureBase64 && data.figureType) {
      figurePath = `papers/${data.eventId}/fig-${crypto.randomUUID()}.${data.figureType.split("/")[1]}`;
      const up = await db.storage.from(BUCKET).upload(figurePath, Buffer.from(data.figureBase64, "base64"), { contentType: data.figureType });
      if (up.error) return { ok: false as const, message: "The picture could not be saved. Please try a smaller one." };
    }
    const year = new Date().getUTCFullYear();
    const { count } = await db.from("event_abstracts").select("id", { count: "exact", head: true }).eq("event_id", data.eventId);
    const b = new Uint8Array(2); crypto.getRandomValues(b);
    const submissionNo = `ABS-${year}-${String((count ?? 0) + 1).padStart(3, "0")}${Array.from(b, (x) => (x % 36).toString(36)).join("").toUpperCase()}`;
    const { error } = await db.from("event_abstracts").insert({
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
    if (!apiKey) return { ok: false as const, message: "Auto-fill is not available right now. Please type your details below." };
    const instruction = `Read this research abstract and return ONLY a JSON object with keys: title (string), authors (array of {name, affiliation, email}; first is the main author), abstract (string, the abstract body only, max ${settings.wordLimit} words, no headings), keywords (array of up to 5 strings), figureCaption (string, caption of the first figure/graph if any, else ""). COPY TEXT VERBATIM, character for character: never translate, never transliterate, never rephrase or correct. Documents often mix languages (e.g. Hindi with English words, acronyms like ICT, NEP 2020, names, citations): keep every word in the exact script it was written in — English words stay in Latin letters, Hindi stays in Devanagari. Keep all mathematical equations, formulas, chemical formulas, Greek letters, superscripts/subscripts (use Unicode like x², H₂O), units and special symbols exactly as written; never drop or simplify them. Do not invent anything not in the document.`;
    const content: any[] = [{ type: "text", text: instruction }];
    if (data.pdfBase64) content.push({ type: "file", file: { filename: "abstract.pdf", file_data: `data:application/pdf;base64,${data.pdfBase64}` } });
    else content.push({ type: "text", text: `DOCUMENT:\n${data.text!.slice(0, 50_000)}` });
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "google/gemini-3.8-flash", messages: [{ role: "user", content }], response_format: { type: "json_object" } }),
    });
    if (!res.ok) {
      console.error("abstract extract failed", res.status, await res.text().catch(() => ""));
      return { ok: false as const, message: res.status === 429 ? "Too many requests. Please wait a minute and try again." : "We could not read this file. Please type your details below." };
    }
    const json = await res.json().catch(() => null) as any;
    const raw = String(json?.choices?.[0]?.message?.content ?? "").replace(/^```(json)?|```$/g, "").trim();
    let parsed: any; try { parsed = JSON.parse(raw); } catch { return { ok: false as const, message: "We could not read this file. Please type your details below." }; }
    if (AI_EXTRACT_COST > 0) await db.rpc("adjust_wallet", { _org: ev.organization_id, _credits: -AI_EXTRACT_COST, _reason: "AI abstract auto-fill" });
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
    const [{ data: s }, { data: rows }] = await Promise.all([
      db.from("event_paper_settings").select("*").eq("event_id", data.eventId).maybeSingle(),
      db.from("event_abstracts").select("*, participants(payment_status,certificate_id)").eq("event_id", data.eventId).order("created_at", { ascending: false }),
    ]);
    const settings = mapSettings(s);
    const list = await Promise.all((rows ?? []).map(async (r: any) => {
      const fig = r.figure_path ? (await db.storage.from(BUCKET).createSignedUrl(r.figure_path, 3600)).data?.signedUrl ?? null : null;
      const a = { id: r.id as string, submissionNo: r.submission_no as string, title: r.title as string, track: r.track as string | null, presentationType: r.presentation_type as string,
        abstractText: r.abstract_text as string, keywords: (r.keywords ?? []) as string[], authorName: r.author_name as string, authorEmail: r.author_email as string, authorMobile: r.author_mobile as string,
        authorAffiliation: r.author_affiliation as string | null, coAuthors: (r.co_authors ?? []) as { name: string; affiliation: string; email: string }[], figureUrl: fig, hasFigure: !!r.figure_path,
        figureCaption: r.figure_caption as string | null, intakeMode: r.intake_mode as string, status: r.status as string, inSouvenir: r.in_souvenir as boolean, organizerNote: r.organizer_note as string | null,
        participantId: r.participant_id as string | null, registrationId: r.participants?.certificate_id ?? null, paymentStatus: r.participants?.payment_status ?? null, createdAt: r.created_at as string };
      return { ...a, badge: abstractBadge({ ...a, wordLimit: settings.wordLimit }) };
    }));
    return { event: { id: event.id, title: event.title, slug: event.slug, isPaid: event.is_paid }, settings, abstracts: list, autofillCredits: await creditPrice(db, "abstract_autofill_credits", 2) };
  });

export const savePaperSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), enabled: z.boolean(), deadline: z.string().nullable(), tracks: z.array(z.string().trim().min(1).max(120)).max(30), wordLimit: z.number().int().min(100).max(1000), allowAiUpload: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.enabled && !data.deadline) throw new Error("Please choose the last date for abstracts.");
    const { supabaseAdmin: db } = await requirePaperManager(context.supabase, context.userId, data.eventId);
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
    edit: z.object({ title: z.string().trim().min(5).max(300), abstractText: z.string().trim().min(30).max(6000), authorAffiliation: z.string().trim().max(200), figureCaption: z.string().trim().max(300), keywords: z.array(z.string().trim().min(1).max(60)).max(8), coAuthors: z.array(coAuthor).max(10) }).optional(),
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
    if (data.edit) Object.assign(patch, { title: data.edit.title, abstract_text: data.edit.abstractText, author_affiliation: data.edit.authorAffiliation || null, figure_caption: data.edit.figureCaption || null, keywords: data.edit.keywords, co_authors: data.edit.coAuthors });
    const { error } = await db.from("event_abstracts").update(patch as any).eq("id", data.id);
    if (error) throw new Error("Could not save.");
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
