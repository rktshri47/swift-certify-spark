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
  const since = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
  const { data: verified } = await supabaseAdmin.from("otp_challenges").select("id").eq("user_id", userId)
    .eq("purpose", "staff_auth").not("consumed_at", "is", null).gte("consumed_at", since).limit(1).maybeSingle();
  const list = (roles ?? []) as { role: string; organization_id: string | null }[];
  const allowed = event && contact?.is_active && verified && list.some((r) =>
    r.role === "platform_admin" || (r.organization_id === event.organization_id && managerRoles.includes(r.role)));
  if (!allowed) throw new Error("You cannot manage certificates for this event.");
  return { supabaseAdmin, event };
}

export const getEventTemplate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await requireManager(context.supabase, context.userId, data.eventId);
    const { data: row } = await supabaseAdmin.from("certificate_templates")
      .select("id,title,orientation,background_image_url,canvas_schema").eq("event_id", data.eventId)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const layout = parseLayout(row?.canvas_schema);
    const { signRefs } = await import("./template-assets.server");
    const signed = await signRefs(supabaseAdmin, [row?.background_image_url, ...layout.signatures.map((s) => s.imageUrl)]);
    return {
      signed,
      id: row?.id ?? null,
      title: row?.title ?? "Participation certificate",
      orientation: (row?.orientation === "portrait" ? "portrait" : "landscape") as "landscape" | "portrait",
      backgroundUrl: row?.background_image_url ?? null,
      layout,
    };
  });

export const saveEventTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(), id: z.string().uuid().nullable(), title: z.string().trim().min(2).max(120),
    orientation: z.enum(["landscape", "portrait"]), backgroundUrl: z.string().max(500).nullable(), layout: layoutSchema,
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, event } = await requireManager(context.supabase, context.userId, data.eventId);
    const row = { event_id: data.eventId, organization_id: event!.organization_id, title: data.title, orientation: data.orientation, background_image_url: data.backgroundUrl, canvas_schema: data.layout };
    const res = data.id
      ? await supabaseAdmin.from("certificate_templates").update(row).eq("id", data.id).eq("event_id", data.eventId).select("id").single()
      : await supabaseAdmin.from("certificate_templates").insert(row).select("id").single();
    if (res.error) return { ok: false as const, message: "The design could not be saved." };
    await supabaseAdmin.from("audit_logs").insert({ action: "certificate_template_saved", event_id: data.eventId, organization_id: event!.organization_id, performed_by: context.userId, metadata: { templateId: res.data.id } });
    return { ok: true as const, id: res.data.id };
  });

export const uploadTemplateImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(), kind: z.enum(["background", "signature"]),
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
