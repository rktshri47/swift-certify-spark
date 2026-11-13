import { createServerFn } from "@tanstack/react-start";
import { normalizeCommittee } from "@/lib/committee";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { abstractBadge, souvenirPlan } from "./abstract-rules";
import { creditPrice, requirePaperManager } from "./abstract.functions";

const BUCKET = "certificate-assets";

const messageSchema = z.object({
  id: z.string().min(1).max(40), kind: z.enum(["text", "letterhead"]),
  name: z.string().trim().max(120).default(""), designation: z.string().trim().max(160).default(""),
  text: z.string().max(6000).default(""), photoRef: z.string().max(400).nullable().default(null), imageRef: z.string().max(400).nullable().default(null),
});
const configSchema = z.object({
  title: z.string().trim().max(200).default(""), subtitle: z.string().trim().max(300).default(""),
  isbn: z.string().trim().max(60).default(""), volume: z.string().trim().max(80).default(""),
  coverRef: z.string().max(400).nullable().default(null), onlyPaidAuthors: z.boolean().default(false),
  messages: z.array(messageSchema).max(15).default([]),
  committee: z.array(z.object({ group: z.string().trim().max(80), names: z.string().max(3000) })).max(15).default([]),
});
export type SouvenirConfig = z.infer<typeof configSchema>;

function readConfig(v: unknown): SouvenirConfig {
  const r = configSchema.safeParse(v ?? {}); return r.success ? r.data : configSchema.parse({});
}

async function sign(db: any, ref: string | null | undefined, secs = 3600) {
  if (!ref?.startsWith("asset:")) return null;
  return (await db.storage.from(BUCKET).createSignedUrl(ref.slice(6), secs)).data?.signedUrl ?? null;
}

async function loadState(db: any, eventId: string) {
  const [{ data: s }, { data: rows }] = await Promise.all([
    db.from("event_paper_settings").select("*").eq("event_id", eventId).maybeSingle(),
    db.from("event_abstracts").select("*, participants(payment_status)").eq("event_id", eventId).order("track").order("title"),
  ]);
  const wordLimit = s?.word_limit ?? 300;
  const items = (rows ?? []).map((r: any) => ({ row: r, id: r.id as string, status: r.status as string, inSouvenir: !!r.in_souvenir, paymentStatus: (r.participants?.payment_status ?? null) as string | null,
    badge: abstractBadge({ title: r.title, abstractText: r.abstract_text, authorAffiliation: r.author_affiliation, coAuthors: r.co_authors ?? [], hasFigure: !!r.figure_path, figureCaption: r.figure_caption, keywords: r.keywords ?? [], wordLimit }).badge }));
  return { s, items };
}

export const getSouvenir = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { s, items } = await loadState(db, data.eventId);
    const config = readConfig(s?.souvenir);
    const { data: ev } = await db.from("events").select("event_page_content").eq("id", data.eventId).maybeSingle();
    const eventCommittee = normalizeCommittee((ev?.event_page_content as { committee?: unknown } | null)?.committee);
    if (!config.committee.length && eventCommittee.length) config.committee = eventCommittee.slice(0, 15);
    const rate = await creditPrice(db, "souvenir_credits_per_abstract", 5);
    const plan = souvenirPlan(items, s?.souvenir_paid_ids ?? [], config.onlyPaidAuthors, rate);
    const { data: org } = await db.from("organizations").select("wallet_balance_credits").eq("id", event.organization_id).maybeSingle();
    const previews: Record<string, string> = {};
    for (const ref of [config.coverRef, ...config.messages.flatMap((m) => [m.photoRef, m.imageRef])]) { if (ref) { const u = await sign(db, ref); if (u) previews[ref] = u; } }
    return { slug: event.slug, eventTitle: event.title, config, eventCommittee, previews, rate, plan, balance: Number(org?.wallet_balance_credits ?? 0),
      locked: !!s?.souvenir_locked_at, lockedAt: s?.souvenir_locked_at ?? null, published: !!s?.souvenir_published, enabled: !!s?.enabled };
  });

export const saveSouvenir = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), config: configSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { data: s } = await db.from("event_paper_settings").select("souvenir_locked_at").eq("event_id", data.eventId).maybeSingle();
    if (s?.souvenir_locked_at) return { ok: false as const, message: "The souvenir is locked. Unlock it to make changes." };
    const { error } = await db.from("event_paper_settings").upsert({ event_id: data.eventId, souvenir: data.config });
    if (error) return { ok: false as const, message: "Could not save." };
    return { ok: true as const };
  });

export const uploadSouvenirImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), base64: z.string().min(10).max(7_000_000), contentType: z.enum(["image/png", "image/jpeg", "image/webp"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const path = `papers/${data.eventId}/souvenir-${crypto.randomUUID()}.${data.contentType.split("/")[1]}`;
    const up = await db.storage.from(BUCKET).upload(path, Buffer.from(data.base64, "base64"), { contentType: data.contentType });
    if (up.error) return { ok: false as const, message: "The picture could not be saved." };
    return { ok: true as const, ref: `asset:${path}`, url: (await sign(db, `asset:${path}`)) ?? "" };
  });

/* Turns a rough message into formal, respectful language for a souvenir page. */
export const polishMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), text: z.string().trim().min(10).max(6000), name: z.string().max(120).default(""), designation: z.string().max(160).default("") }).parse(i))
  .handler(async ({ data, context }) => {
    const { event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return { ok: false as const, message: "AI Polish is not available right now." };
    const prompt = `Rewrite this message for the printed souvenir of "${event.title}" in formal, warm, respectful academic language. Keep the same language as the original (Hindi stays Hindi, English stays English). Keep all facts; do not add new claims. 120–250 words. Return only the message text, no title or signature.\nSender: ${data.name} ${data.designation}\n\nMESSAGE:\n${data.text}`;
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "google/gemini-3.8-flash", messages: [{ role: "user", content: prompt }] }),
    });
    if (!res.ok) { console.error("polishMessage", res.status, await res.text().catch(() => "")); return { ok: false as const, message: res.status === 429 ? "Too many requests. Please wait a minute." : "AI Polish could not finish. Please try again." }; }
    const json = await res.json().catch(() => null) as any;
    const text = String(json?.choices?.[0]?.message?.content ?? "").trim();
    return text ? { ok: true as const, text } : { ok: false as const, message: "AI Polish could not finish. Please try again." };
  });

async function buildSnapshot(db: any, eventId: string, fallbackTitle: string, config: SouvenirConfig, includedIds: string[], items: any[]) {
    const byId = new Map(items.map((i: any) => [i.id, i.row]));
    const { data: ev } = await db.from("events").select("title,start_date,venue_name,organizations(name,logo_url)").eq("id", eventId).single();
    const snapshot = {
      compiledAt: new Date().toISOString(), config,
      event: { title: ev?.title ?? fallbackTitle, startDate: ev?.start_date, venue: ev?.venue_name, organizationName: (ev?.organizations as any)?.name ?? "", logoRef: (ev?.organizations as any)?.logo_url ?? null },
      abstracts: includedIds.map((id) => { const r: any = byId.get(id); return {
        id, submissionNo: r.submission_no, title: r.title, track: r.track ?? "", type: r.presentation_type,
        authors: [{ name: r.author_name, affiliation: r.author_affiliation ?? "" }, ...((r.co_authors ?? []) as any[]).map((c) => ({ name: c.name, affiliation: c.affiliation ?? "" }))],
        abstract: r.abstract_text, keywords: r.keywords ?? [], figureRef: r.figure_path ? `asset:${r.figure_path}` : null, figureCaption: r.figure_caption ?? "" }; }),
    };
    return snapshot;
}

async function signSnapshot(db: any, snap: any) {
  const urls: Record<string, string> = {};
  const refs = [snap.event?.logoRef, snap.config?.coverRef, ...(snap.config?.messages ?? []).flatMap((m: any) => [m.photoRef, m.imageRef]), ...(snap.abstracts ?? []).map((a: any) => a.figureRef)];
  for (const r of refs) { if (r && !urls[r]) { const u = await sign(db, r, 6 * 3600); if (u) urls[r] = u; else if (/^https?:/.test(r)) urls[r] = r; } }
  return urls;
}

/* Organizer preview of the book from live data; nothing is charged or published. */
export const getSouvenirPreview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { s, items } = await loadState(db, data.eventId);
    const config = readConfig(s?.souvenir);
    const plan = souvenirPlan(items, [], config.onlyPaidAuthors, 0);
    const snapshot = await buildSnapshot(db, data.eventId, event.title, config, plan.includedIds, items);
    return { snapshot: snapshot as any, urls: await signSnapshot(db, snapshot) };
  });

/* Final Lock & Compile: freezes a snapshot, charges only abstracts never charged before, and publishes the e-souvenir. */
export const compileSouvenir = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), expectedCost: z.number().int().min(0) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db, event } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    const { s, items } = await loadState(db, data.eventId);
    const config = readConfig(s?.souvenir);
    const rate = await creditPrice(db, "souvenir_credits_per_abstract", 5);
    const plan = souvenirPlan(items, s?.souvenir_paid_ids ?? [], config.onlyPaidAuthors, rate);
    if (!plan.canCompile) return { ok: false as const, message: plan.includedIds.length ? `${plan.notReadyCount} abstracts still need review.` : "No accepted abstracts to include yet." };
    if (plan.cost !== data.expectedCost) return { ok: false as const, message: "The number of abstracts changed. Please check the cost again." };
    if (plan.cost > 0) {
      const { error } = await db.rpc("adjust_wallet", { _org: event.organization_id, _credits: -plan.cost, _reason: `Souvenir: ${plan.newIds.length} abstracts` });
      if (error) return { ok: false as const, message: `This needs ${plan.cost} credits. Please recharge the wallet.` };
    }
    const snapshot = await buildSnapshot(db, data.eventId, event.title, config, plan.includedIds, items);
    const paid = [...new Set([...(s?.souvenir_paid_ids ?? []), ...plan.newIds])];
    const { error } = await db.from("event_paper_settings").upsert({ event_id: data.eventId, souvenir_snapshot: snapshot as any, souvenir_paid_ids: paid, souvenir_locked_at: new Date().toISOString(), souvenir_published: true });
    if (error) return { ok: false as const, message: "The souvenir could not be saved." };
    await db.from("audit_logs").insert({ action: "souvenir_compiled", event_id: data.eventId, organization_id: event.organization_id, performed_by: context.userId, metadata: { abstracts: plan.includedIds.length, charged: plan.newIds.length, credits: plan.cost } });
    return { ok: true as const, charged: plan.cost, count: plan.includedIds.length };
  });

export const unlockSouvenir = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await requirePaperManager(context.supabase, context.userId, data.eventId);
    await db.from("event_paper_settings").update({ souvenir_locked_at: null }).eq("event_id", data.eventId);
    return { ok: true as const };
  });

/* Public e-souvenir: only the frozen snapshot, never live drafts. */
export const getPublicSouvenir = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ slug: z.string().min(1).max(150) }).parse(i))
  .handler(async ({ data }) => {
    const db = (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    const { data: ev } = await db.from("events").select("id").eq("slug", data.slug).eq("is_published", true).maybeSingle();
    if (!ev) return null;
    const { data: s } = await db.from("event_paper_settings").select("souvenir_snapshot,souvenir_published").eq("event_id", ev.id).maybeSingle();
    if (!s?.souvenir_published || !s.souvenir_snapshot) return null;
    const snap = s.souvenir_snapshot as any;
    const urls = await signSnapshot(db, snap);
    return { snapshot: snap as { compiledAt: string; config: SouvenirConfig; event: { title: string; startDate: string; venue: string | null; organizationName: string; logoRef: string | null };
      abstracts: { id: string; submissionNo: string; title: string; track: string; type: string; authors: { name: string; affiliation: string }[]; abstract: string; keywords: string[]; figureRef: string | null; figureCaption: string }[] }, urls };
  });
