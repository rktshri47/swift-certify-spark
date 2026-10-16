import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Public entry pass: anyone holding the Registration ID can open it (like the badge QR itself). Only pass-safe fields are returned. */
export const getEntryPass = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().trim().min(3).max(24) }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { signRefs } = await import("./template-assets.server");
    const { data: p } = await supabaseAdmin
      .from("participants")
      .select("certificate_id,name_english,name_devanagari,organization_or_school,designation_or_grade,participant_role,role_detail,photo_url,checkin_status,events!inner(title,slug,start_date,end_date,venue_name,is_published,organizations!inner(name,logo_url))")
      .eq("certificate_id", data.id.toUpperCase())
      .maybeSingle();
    if (!p || !p.events.is_published) return null;
    const signed = await signRefs(supabaseAdmin, [p.photo_url, p.events.organizations.logo_url]);
    const sign = (v: string | null) => (v ? (v.startsWith("asset:") ? signed[v] ?? null : v) : null);
    return {
      registrationId: p.certificate_id,
      name: p.name_english,
      nameLocal: p.name_devanagari && !/\?/.test(p.name_devanagari) ? p.name_devanagari : null,
      organization: p.organization_or_school,
      designation: p.designation_or_grade,
      role: p.participant_role,
      roleDetail: p.role_detail,
      photoUrl: sign(p.photo_url),
      checkedIn: p.checkin_status,
      eventTitle: p.events.title,
      eventSlug: p.events.slug,
      startDate: p.events.start_date,
      endDate: p.events.end_date,
      venue: p.events.venue_name,
      orgName: p.events.organizations.name,
      orgLogo: sign(p.events.organizations.logo_url),
    };
  });

/** Attendee self-upload: allowed only while no photo is on file, so a known ID can't be used to replace someone's photo. */
export const selfUploadPhoto = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ id: z.string().trim().min(3).max(24), base64: z.string().min(100).max(2_800_000) }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("participants").select("id,photo_url,events!inner(organization_id)").eq("certificate_id", data.id.toUpperCase()).maybeSingle();
    if (!p) return { ok: false as const, message: "Registration not found." };
    if (p.photo_url) return { ok: false as const, message: "A photo is already on your pass. Please ask the organizer to change it." };
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 2 * 1024 * 1024) return { ok: false as const, message: "The photo is too large." };
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8)) return { ok: false as const, message: "Please choose a photo." };
    const path = `photos/${p.events.organization_id}/${p.id}-${crypto.randomUUID()}.jpeg`;
    const up = await supabaseAdmin.storage.from("certificate-assets").upload(path, bytes, { contentType: "image/jpeg" });
    if (up.error) return { ok: false as const, message: "The photo could not be saved. Please try again." };
    await supabaseAdmin.from("participants").update({ photo_url: `asset:${path}` }).eq("id", p.id).is("photo_url", null);
    return { ok: true as const };
  });
