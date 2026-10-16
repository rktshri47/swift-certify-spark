import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// The account photo lives in certificate-assets; its ref is kept in the user's app_metadata (server-written only).
function emailOf(claims: unknown) {
  const e = (claims as { email?: string } | null)?.email;
  return e ? e.toLowerCase() : null;
}

export const getMyPhoto = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const ref = (data.user?.app_metadata as { photo_ref?: string } | undefined)?.photo_ref;
    if (!ref) return { url: null as string | null };
    const { data: s } = await supabaseAdmin.storage.from("certificate-assets").createSignedUrl(ref.slice("asset:".length), 3600);
    return { url: s?.signedUrl ?? null };
  });

export const setMyPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ contentType: z.enum(["image/png", "image/jpeg", "image/webp"]), base64: z.string().max(2_800_000) }).parse(i))
  .handler(async ({ data, context }) => {
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 2 * 1024 * 1024) return { ok: false as const, message: "The photo must be under 2 MB." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `photos/users/${context.userId}-${crypto.randomUUID()}.${data.contentType.split("/")[1]}`;
    const up = await supabaseAdmin.storage.from("certificate-assets").upload(path, bytes, { contentType: data.contentType });
    if (up.error) return { ok: false as const, message: "The photo could not be uploaded." };
    const ref = `asset:${path}`;
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    await supabaseAdmin.auth.admin.updateUserById(context.userId, { app_metadata: { ...(u.user?.app_metadata ?? {}), photo_ref: ref } });
    // Reuse on this person's registrations that still have no photo (organizer photos are never replaced).
    const email = emailOf(context.claims);
    if (email) await supabaseAdmin.from("participants").update({ photo_url: ref }).ilike("email", email.replace(/[%_\\]/g, "\\$&")).is("photo_url", null);
    return { ok: true as const };
  });

export const removeMyPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const { photo_ref: _r, ...rest } = (u.user?.app_metadata ?? {}) as Record<string, unknown>;
    await supabaseAdmin.auth.admin.updateUserById(context.userId, { app_metadata: { ...rest, photo_ref: null } });
    return { ok: true as const };
  });
