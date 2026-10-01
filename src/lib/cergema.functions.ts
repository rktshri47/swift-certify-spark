import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import type { CertificateVerification, EventContent, PublicEvent } from "./cergema.types";

function publicClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Event service is unavailable.");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}

function asObjects(value: Json): { name: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => item && typeof item === "object" && !Array.isArray(item) && typeof item["name"] === "string" ? [{ name: item["name"] }] : []);
}

function mapEvent(row: Database["public"]["Tables"]["events"]["Row"] & { organizations: { name: string } | null }): PublicEvent {
  const description = row.description_bilingual && typeof row.description_bilingual === "object" && !Array.isArray(row.description_bilingual) ? row.description_bilingual : {};
  const content = row.event_page_content && typeof row.event_page_content === "object" && !Array.isArray(row.event_page_content) ? row.event_page_content : {};
  return {
    id: row.id, title: row.title, slug: row.slug, eventType: row.event_type,
    startDate: row.start_date, endDate: row.end_date, venueName: row.venue_name,
    heroImageUrl: row.hero_image_url, description: description as PublicEvent["description"],
    rules: row.rules_and_guidelines, content: content as EventContent,
    coHosts: asObjects(row.co_hosts), sponsors: asObjects(row.sponsors),
    registrationOpen: row.is_registration_open, completed: row.is_completed,
    organizationName: row.organizations?.name ?? "CerGeMA Partner",
  };
}

export const listPublicEvents = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await publicClient().from("events").select("*, organizations(name)").eq("is_published", true).order("start_date");
  if (error) throw new Error("Events could not be loaded.");
  return data.map(mapEvent);
});

export const getPublicEvent = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(150) }).parse(input))
  .handler(async ({ data }) => {
    const result = await publicClient().from("events").select("*, organizations(name)").eq("slug", data.slug).eq("is_published", true).maybeSingle();
    if (result.error || !result.data) return null;
    return mapEvent(result.data);
  });

export const verifyCertificate = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ certificateId: z.string().trim().min(8).max(24) }).parse(input))
  .handler(async ({ data }): Promise<CertificateVerification | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("participants")
      .select("certificate_id,name_english,name_devanagari,certificate_hash_sha256,certificate_issued_at,events!inner(title,start_date,is_published,organizations!inner(name))")
      .eq("certificate_id", data.certificateId.toUpperCase()).eq("events.is_published", true).not("certificate_issued_at", "is", null).maybeSingle();
    if (result.error || !result.data || !result.data.certificate_issued_at || !result.data.certificate_hash_sha256) return null;
    const event = result.data.events;
    return { certificateId: result.data.certificate_id, participantName: result.data.name_english,
      participantNameLocal: result.data.name_devanagari, eventTitle: event.title, eventDate: event.start_date,
      organizationName: event.organizations.name, certificateHash: result.data.certificate_hash_sha256,
      issuedAt: result.data.certificate_issued_at };
  });

const registrationSchema = z.object({
  eventId: z.string().uuid(), nameEnglish: z.string().trim().min(2).max(120), nameLocal: z.string().trim().max(120).optional(),
  mobile: z.string().trim().min(8).max(20), email: z.string().email().max(200), organization: z.string().trim().max(160).optional(),
});

export const registerParticipant = createServerFn({ method: "POST" }).inputValidator((input) => registrationSchema.parse(input)).handler(async ({ data }) => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const eventResult = await supabaseAdmin.from("events").select("is_registration_open,is_published").eq("id", data.eventId).maybeSingle();
  if (!eventResult.data?.is_published || !eventResult.data.is_registration_open) return { ok: false, message: "Registration is not open for this event." };
  const tokenBytes = new Uint8Array(5); crypto.getRandomValues(tokenBytes);
  const token = Array.from(tokenBytes, (byte) => byte.toString(36).padStart(2, "0")).join("").toUpperCase().slice(0, 9);
  const { error } = await supabaseAdmin.from("participants").insert({ event_id: data.eventId, certificate_id: `CGM-2026-${token}`, name_english: data.nameEnglish,
    name_devanagari: data.nameLocal || null, mobile_number: data.mobile, email: data.email, organization_or_school: data.organization || null });
  if (error?.code === "23505") return { ok: false, message: "This mobile number is already registered for the event." };
  if (error) return { ok: false, message: "Registration could not be completed. Please try again." };
  return { ok: true, message: "Registration confirmed. Your digital badge will arrive after verification." };
});