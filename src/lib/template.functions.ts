import { AI_UNAVAILABLE } from "./ai-service";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { layoutSchema, parseLayout } from "./certificate-template";

const managerRoles = ["platform_admin", "org_admin", "event_manager"];

async function requireManager(supabase: any, userId: string, eventId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: roles }, { data: contact }, { data: event }] = await Promise.all([
    supabase.from("user_roles").select("role,organization_id").eq("user_id", userId),
    supabase.from("staff_contacts").select("is_active").eq("user_id", userId).maybeSingle(),
    supabaseAdmin.from("events").select("id,organization_id").eq("id", eventId).maybeSingle(),
  ]);
  const since = new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString();
  const { data: verified } = await supabaseAdmin.from("otp_challenges").select("id").eq("user_id", userId)
    .in("purpose", ["staff_auth", "workspace_mobile"]).not("consumed_at", "is", null).gte("consumed_at", since).limit(1).maybeSingle();
  const list = (roles ?? []) as { role: string; organization_id: string | null }[];
  const allowed = event && contact?.is_active && verified && list.some((r) =>
    r.role === "platform_admin" || (r.organization_id === event.organization_id && managerRoles.includes(r.role)));
  if (!allowed) throw new Error("You cannot manage certificates for this event.");
  return { supabaseAdmin, event };
}

export type Partner = { name: string; role: string; logoUrl: string | null };
export function readPartners(v: unknown): Partner[] {
  return (Array.isArray(v) ? v : []).filter((p) => p && typeof p.name === "string").slice(0, 8)
    .map((p: any) => ({ name: String(p.name).slice(0, 120), role: String(p.role ?? "").slice(0, 80), logoUrl: typeof p.logoUrl === "string" ? p.logoUrl : null }));
}

export const getEventTemplate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const [{ data: row }, { data: ev }, { data: org }, { data: siblings }, { count: issuedCount }] = await Promise.all([
      supabaseAdmin.from("certificate_templates").select("id,title,orientation,background_image_url,canvas_schema").eq("event_id", data.eventId)
        .order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin.from("events").select("sponsors").eq("id", data.eventId).maybeSingle(),
      supabaseAdmin.from("organizations").select("logo_url,signatories,preferred_languages,tier").eq("id", event!.organization_id).maybeSingle(),
      supabaseAdmin.from("certificate_templates").select("event_id,title,events!inner(title)").eq("organization_id", event!.organization_id).neq("event_id", data.eventId).order("updated_at", { ascending: false }).limit(50),
      supabaseAdmin.from("participants").select("id", { count: "exact", head: true }).eq("event_id", data.eventId).not("certificate_issued_at", "is", null),
    ]);
    const layout = parseLayout(row?.canvas_schema);
    const partners = readPartners(ev?.sponsors);
    const orgLogo = (org?.logo_url ?? null) as string | null;
    const signatories = readSignatories((org as any)?.signatories);
    const { signRefs } = await import("./template-assets.server");
    const signed = await signRefs(supabaseAdmin, [...signatories.map((s) => s.imageUrl), row?.background_image_url, ...layout.signatures.map((s) => s.imageUrl), ...layout.logos.map((l) => l.imageUrl), orgLogo, ...partners.map((p) => p.logoUrl)]);
    const seen = new Set<string>();
    const otherDesigns = (siblings ?? []).flatMap((t: any) => (t.event_id && !seen.has(t.event_id) && seen.add(t.event_id) ? [{ eventId: t.event_id as string, eventTitle: t.events?.title as string, title: t.title as string }] : []));
    return {
      signed, partners, orgLogo, otherDesigns, signatories, issuedCount: issuedCount ?? 0, poweredBy: (org as any)?.tier === "free_community",
      orgLanguages: await (async () => {
        const { data: ps } = await supabaseAdmin.from("platform_settings").select("default_languages").eq("id", "global_config").maybeSingle();
        const { resolveLanguages } = await import("./languages");
        return resolveLanguages((org as any)?.preferred_languages, (ps as any)?.default_languages);
      })(),
      id: row?.id ?? null,
      title: row?.title ?? "Participation certificate",
      orientation: (row?.orientation === "portrait" ? "portrait" : "landscape") as "landscape" | "portrait",
      backgroundUrl: row?.background_image_url ?? null,
      layout,
    };
  });

/** Copy another event's design (same organization) into the editor. Nothing is saved until the user clicks Save. */
export const copyEventTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), sourceEventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const target = await requireManager(context.supabase, context.userId, data.eventId);
    const source = await requireManager(context.supabase, context.userId, data.sourceEventId);
    if (target.event!.organization_id !== source.event!.organization_id) return { ok: false as const, message: "You can only copy designs within the same organization." };
    const { data: row } = await source.supabaseAdmin.from("certificate_templates").select("orientation,background_image_url,canvas_schema").eq("event_id", data.sourceEventId)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (!row) return { ok: false as const, message: "That event has no saved design yet." };
    const layout = parseLayout(row.canvas_schema);
    const { signRefs } = await import("./template-assets.server");
    const signed = await signRefs(source.supabaseAdmin, [row.background_image_url, ...layout.signatures.map((s) => s.imageUrl), ...layout.logos.map((l) => l.imageUrl)]);
    return { ok: true as const, signed, layout, backgroundUrl: row.background_image_url as string | null, orientation: (row.orientation === "portrait" ? "portrait" : "landscape") as "landscape" | "portrait" };
  });

export type Signatory = { id: string; name: string; title: string; imageUrl: string | null };
export function readSignatories(v: unknown): Signatory[] {
  return (Array.isArray(v) ? v : []).filter((s) => s && typeof s.id === "string" && typeof s.name === "string").slice(0, 12)
    .map((s: any) => ({ id: s.id, name: String(s.name).slice(0, 80), title: String(s.title ?? "").slice(0, 80), imageUrl: typeof s.imageUrl === "string" ? s.imageUrl : null }));
}

/** Co-hosts and sponsors added from the certificate designer are saved to the event, so Settings shows them too. */
export const saveEventPartners = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), partners: z.array(z.object({
    name: z.string().trim().min(1).max(120), role: z.string().trim().max(80),
    logoUrl: z.string().regex(/^asset:partners\/[\w\-./]+$/).max(300).nullable(),
  })).max(8) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const { error } = await supabaseAdmin.from("events").update({ sponsors: data.partners }).eq("id", data.eventId);
    if (error) return { ok: false as const, message: "The co-host could not be saved." };
    await supabaseAdmin.from("audit_logs").insert({ action: "event_partners_updated", event_id: data.eventId, organization_id: event!.organization_id, performed_by: context.userId, metadata: { count: data.partners.length } });
    return { ok: true as const };
  });

/** Organization-wide signatory library: saved once, ticked in any event's certificate. */
export const saveOrgSignatories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), signatories: z.array(z.object({
    id: z.string().min(1).max(60), name: z.string().trim().min(1).max(80), title: z.string().trim().max(80),
    imageUrl: z.string().regex(/^asset:[\w\-./]+$/).max(300).nullable(),
  })).max(12) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const { error } = await supabaseAdmin.from("organizations").update({ signatories: data.signatories } as any).eq("id", event!.organization_id);
    if (error) return { ok: false as const, message: "The signatories could not be saved." };
    await supabaseAdmin.from("audit_logs").insert({ action: "organization_signatories_updated", organization_id: event!.organization_id, performed_by: context.userId, metadata: { count: data.signatories.length } });
    return { ok: true as const };
  });

/** Save the organization's main logo so every event can reuse it. */
export const setOrganizationLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), ref: z.string().regex(/^asset:[\w\-./]+$/).max(300) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const { error } = await supabaseAdmin.from("organizations").update({ logo_url: data.ref }).eq("id", event!.organization_id);
    if (error) return { ok: false as const, message: "The logo could not be saved." };
    await supabaseAdmin.from("audit_logs").insert({ action: "organization_logo_updated", organization_id: event!.organization_id, performed_by: context.userId, metadata: {} });
    return { ok: true as const };
  });

export const saveEventTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(), id: z.string().uuid().nullable(), title: z.string().trim().min(2).max(120),
    orientation: z.enum(["landscape", "portrait"]), backgroundUrl: z.string().max(500).nullable(), layout: layoutSchema,
    confirmAfterIssue: z.boolean().optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const { count: issued } = await supabaseAdmin.from("participants").select("id", { count: "exact", head: true }).eq("event_id", data.eventId).not("certificate_issued_at", "is", null);
    if ((issued ?? 0) > 0 && !data.confirmAfterIssue) return { ok: false as const, message: `${issued} certificates are already issued, so this design is protected. Confirm the change first.` };
    if (data.id && data.layout.locked) {
      const { data: cur } = await supabaseAdmin.from("certificate_templates").select("canvas_schema").eq("id", data.id).maybeSingle();
      if ((cur?.canvas_schema as any)?.locked) return { ok: false as const, message: "This design is locked. Unlock it to make changes." };
    }
    const row = { event_id: data.eventId, organization_id: event!.organization_id, title: data.title, orientation: data.orientation, background_image_url: data.backgroundUrl, canvas_schema: data.layout };
    const res = data.id
      ? await supabaseAdmin.from("certificate_templates").update(row).eq("id", data.id).eq("event_id", data.eventId).select("id").single()
      : await supabaseAdmin.from("certificate_templates").insert(row).select("id").single();
    if (res.error) return { ok: false as const, message: "The design could not be saved." };
    await supabaseAdmin.from("audit_logs").insert({ action: "certificate_template_saved", event_id: data.eventId, organization_id: event!.organization_id, performed_by: context.userId, metadata: { templateId: res.data.id, issuedBefore: issued ?? 0 } });
    if ((issued ?? 0) > 0) await supabaseAdmin.from("audit_logs").insert({ action: "certificate_template_changed_after_issue", event_id: data.eventId, organization_id: event!.organization_id, performed_by: context.userId, metadata: { templateId: res.data.id, issuedBefore: issued } });
    return { ok: true as const, id: res.data.id };
  });

export const uploadTemplateImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(), kind: z.enum(["background", "signature", "logo"]),
    contentType: z.enum(["image/png", "image/jpeg", "image/webp"]), base64: z.string().max(4_200_000),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await requireManager(context.supabase, context.userId, data.eventId);
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 3 * 1024 * 1024) return { ok: false as const, message: "Pictures must be under 3 MB." };
    const ext = data.contentType.split("/")[1];
    const path = `${data.eventId}/${data.kind}-${crypto.randomUUID()}.${ext}`;
    const up = await supabaseAdmin.storage.from("certificate-assets").upload(path, bytes, { contentType: data.contentType });
    if (up.error) return { ok: false as const, message: "The picture could not be uploaded." };
    const signed = await supabaseAdmin.storage.from("certificate-assets").createSignedUrl(path, 3600);
    return { ok: true as const, ref: `asset:${path}`, url: signed.data?.signedUrl ?? "" };
  });

const AI_BG_COST = 5;

// AI background tools: "clean" wipes old names/dates/signatures from an uploaded certificate; "border" designs a new blank frame.
export const aiCertificateBackground = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(), mode: z.enum(["clean", "border"]), orientation: z.enum(["landscape", "portrait"]),
    prompt: z.string().trim().max(1500).default(""),
    contentType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(), base64: z.string().max(4_200_000).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const orgId = event!.organization_id as string;
    if (data.mode === "clean" && !data.base64) return { ok: false as const, message: "Choose a certificate picture first." };
    if (data.mode === "border" && data.prompt.length < 3) return { ok: false as const, message: "Describe the border you want." };
    const { data: org } = await supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", orgId).maybeSingle();
    if (!org || org.wallet_balance_credits < AI_BG_COST) return { ok: false as const, message: `This uses ${AI_BG_COST} credits, but the wallet has ${org?.wallet_balance_credits ?? 0}. Please recharge the wallet.` };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Certificate cleanup", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const shape = data.orientation === "portrait" ? "tall A4 portrait (2480x3508)" : "wide A4 landscape (3508x2480)";
    const content = data.mode === "clean"
      ? [{ type: "text", text: `This is a certificate. Remove ALL personal and variable text: recipient names, dates, signatures, signatory names, serial numbers, QR codes and filled-in lines. Keep the border, ornaments, logos, seals, background texture and fixed headings such as "Certificate of Participation". Fill removed areas seamlessly with the matching background so it becomes a clean blank template. Keep it ${shape}. ${data.prompt}` },
         { type: "image_url", image_url: { url: `data:${data.contentType ?? "image/png"};base64,${data.base64}` } }]
      : `Design a blank, elegant, print-quality certificate background, ${shape}. Decorative border and ornaments around the edges only; the large centre area must be plain and empty for text. Do NOT write any words, letters, names, numbers, logos or watermarks. Style: ${data.prompt}`;
    const res = await (await import("./ai-service.server")).observedAiFetch("Certificate cleanup", "https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "google/gemini-2.5-flash-image", messages: [{ role: "user", content }], modalities: ["image", "text"] }),
    });
    if (!res.ok) {
      console.error("AI certificate background failed", res.status);
      return { ok: false as const, message: AI_UNAVAILABLE };
    }
    const json = await res.json().catch(() => null) as any;
    const m = (json?.choices?.[0]?.message?.images?.[0]?.image_url?.url as string | undefined)?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!m) return { ok: false as const, message: "The design could not be made. Please try again." };
    const contentType = m[1]; const imageData = m[2];
    if (!contentType || !imageData) return { ok: false as const, message: AI_UNAVAILABLE };
    const type = ["image/png", "image/jpeg", "image/webp"].includes(contentType) ? contentType : "image/png";
    await (await import("./ai-service.server")).recordAiService("Certificate cleanup", "available");
    const path = `${data.eventId}/background-ai-${crypto.randomUUID()}.${type.split("/")[1]}`;
    const up = await supabaseAdmin.storage.from("certificate-assets").upload(path, Buffer.from(imageData, "base64"), { contentType: type });
    if (up.error) return { ok: false as const, message: "The design could not be saved." };
    const { data: balance, error } = await supabaseAdmin.rpc("adjust_wallet", { _org: orgId, _credits: -AI_BG_COST, _reason: data.mode === "clean" ? "AI certificate cleanup" : "AI certificate border" });
    if (error) return { ok: false as const, message: "Not enough credits in the wallet. Please recharge." };
    await supabaseAdmin.from("audit_logs").insert({ action: "certificate_ai_background", event_id: data.eventId, organization_id: orgId, performed_by: context.userId, metadata: { mode: data.mode } });
    const signed = await supabaseAdmin.storage.from("certificate-assets").createSignedUrl(path, 3600);
    return { ok: true as const, ref: `asset:${path}`, url: signed.data?.signedUrl ?? "", cost: AI_BG_COST, balance: balance as number };
  });

// One-click full certificate design: AI reads the whole step-1 brief, picks the style (colours, fonts)
// and paints a matching background that leaves room for the logos, text and signatures.
export const aiCompleteCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(), orientation: z.enum(["landscape", "portrait"]),
    brief: z.string().trim().min(10).max(3000), logos: z.number().int().min(0).max(6), signatures: z.number().int().min(0).max(3),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const orgId = event!.organization_id as string;
    const { data: org } = await supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", orgId).maybeSingle();
    if (!org || org.wallet_balance_credits < AI_BG_COST) return { ok: false as const, message: `This uses ${AI_BG_COST} credits, but the wallet has ${org?.wallet_balance_credits ?? 0}. Please recharge the wallet.` };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Certificate art direction", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` };
    const fail = (_status: number) => ({ ok: false as const, message: AI_UNAVAILABLE });

    // 1) Art direction (cheap text call)
    const dirRes = await (await import("./ai-service.server")).observedAiFetch("Certificate art direction", "https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers,
      body: JSON.stringify({ model: "google/gemini-3.8-flash", response_format: { type: "json_object" }, messages: [
        { role: "system", content: "You are an award-winning certificate art director creating a premium, modern, clean certificate. Read the event brief, infer its subject (e.g. science, medicine, literature, Indian culture, technology, sports, environment) and reply only with JSON: {\"style\": string (max 80 words: a refined, premium design — subtle elegant frame with rounded inner corners, soft paper texture, and 1-2 tasteful, relevant illustrations or line-art motifs specific to the event subject placed only in the corners/edges; harmonious 2-3 colour palette; generous empty space; minimal unnecessary decoration; absolutely no text, numbers, percentages or layout instructions in the style), \"ink\": \"#rrggbb\" (deep colour for name and title), \"muted\": \"#rrggbb\" (readable colour for body text), \"nameFont\": one of sans|serif|cinzel|playfair, \"bodyFont\": one of sans|serif|cinzel|playfair}. Colours must have strong accessible contrast on the paper. Prefer playfair/cinzel for the name on formal academic or cultural events; serif or sans body." },
        { role: "user", content: data.brief },
      ] }),
    });
    if (!dirRes.ok) { console.error("AI art direction failed", dirRes.status); return fail(dirRes.status); }
    await (await import("./ai-service.server")).recordAiService("Certificate art direction", "available");
    const dirJson = await dirRes.json().catch(() => null) as any;
    let dir: any = {}; try { dir = JSON.parse(String(dirJson?.choices?.[0]?.message?.content ?? "{}").replace(/^```(json)?|```$/g, "")); } catch { /* defaults below */ }
    const hex = (v: unknown, d: string) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d;
    const font = (v: unknown, d: "serif" | "sans" | "cinzel" | "playfair") => ["sans", "serif", "cinzel", "playfair"].includes(v as string) ? v as typeof d : d;
    const style = typeof dir.style === "string" && dir.style.length > 5 ? dir.style.slice(0, 600) : "elegant ivory paper with a gold double border and fine ornaments";

    // 2) Background painting with reserved zones
    const shape = data.orientation === "portrait" ? "tall A4 portrait (2480x3508)" : "wide A4 landscape (3508x2480)";
    const prompt = `A completely blank, empty certificate background sheet, ${shape}, printable artwork only. Style: ${style}. The decorative frame, ornaments and any illustrations stay only along the outer edges and in the four corners. Everything inside the frame is clean, smooth, plain light paper with nothing on it, so other content can be placed later. Perfectly symmetrical, elegant, premium, minimal. Absolutely no text of any kind: no words, no letters, no numbers, no percentages, no labels, no placeholder text, no titles, no names, no signatures, no signature lines, no logos, no emblems, no seals, no badges, no QR codes, no watermarks, no ribbons with writing, no rulers or guide marks.`;
    const res = await (await import("./ai-service.server")).observedAiFetch("Certificate background", "https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST", headers,
      body: JSON.stringify({ model: "google/gemini-3.1-flash-image", messages: [{ role: "user", content: prompt }], modalities: ["image", "text"] }),
    });
    if (!res.ok) { console.error("AI complete certificate failed", res.status); return fail(res.status); }
    const json = await res.json().catch(() => null) as any;
    const m = (json?.choices?.[0]?.message?.images?.[0]?.image_url?.url as string | undefined)?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!m) return fail(500);
    const contentType = m[1]; const imageData = m[2];
    if (!contentType || !imageData) return { ok: false as const, message: AI_UNAVAILABLE };
    const type = ["image/png", "image/jpeg", "image/webp"].includes(contentType) ? contentType : "image/png";
    await (await import("./ai-service.server")).recordAiService("Certificate background", "available");
    const path = `${data.eventId}/background-ai-${crypto.randomUUID()}.${type.split("/")[1]}`;
    const up = await supabaseAdmin.storage.from("certificate-assets").upload(path, Buffer.from(imageData, "base64"), { contentType: type });
    if (up.error) return { ok: false as const, message: "The design could not be saved." };
    const { data: balance, error } = await supabaseAdmin.rpc("adjust_wallet", { _org: orgId, _credits: -AI_BG_COST, _reason: "AI complete certificate design" });
    if (error) return { ok: false as const, message: "Not enough credits in the wallet. Please recharge." };
    await supabaseAdmin.from("audit_logs").insert({ action: "certificate_ai_background", event_id: data.eventId, organization_id: orgId, performed_by: context.userId, metadata: { mode: "complete" } });
    const signed = await supabaseAdmin.storage.from("certificate-assets").createSignedUrl(path, 3600);
    return { ok: true as const, ref: `asset:${path}`, url: signed.data?.signedUrl ?? "", cost: AI_BG_COST, balance: balance as number,
      ink: hex(dir.ink, "#1f2a24"), muted: hex(dir.muted, "#4e5b55"), nameFont: font(dir.nameFont, "serif"), bodyFont: font(dir.bodyFont, "serif") };
  });
