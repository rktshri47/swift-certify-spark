import { createServerFn } from "@tanstack/react-start";
import { readEventPartners } from "./event-rows";
import { CARD_PICTURE } from "./card-picture";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import type { CertificateVerification, EventContent, PublicEvent } from "./cergema.types";
import { hasIssuedCertificate } from "./certificate-access";
import { readCertificateBatch } from "./certificate-batch";
import { certificateGroupDisplay, certificatePersonalEnabled } from "./participant-roles";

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
    coHosts: asObjects(row.co_hosts), sponsors: readEventPartners(row.sponsors).map(({ name, role }) => ({ name, role, logoUrl: null })),
    registrationOpen: row.is_registration_open, completed: row.is_completed,
    organizationName: row.organizations?.name ?? "Utsara Partner",
    fee: { isPaid: !!row.is_paid, flatFee: row.registration_fee_inr ?? 0,
      tiers: (Array.isArray(row.fee_tiers) ? row.fee_tiers : []) as PublicEvent["fee"]["tiers"],
      earlyBirdUntil: row.early_bird_until ?? null, flatEarlyFee: (content as EventContent).early_fee_inr ?? null },
  };
}

async function signCover(admin: any, e: PublicEvent): Promise<PublicEvent> {
  if (!e.heroImageUrl?.startsWith("asset:")) return e;
  const { data } = await admin.storage.from("certificate-assets").createSignedUrl(e.heroImageUrl.slice(6), 60 * 60 * 24 * 7);
  return { ...e, heroImageUrl: data?.signedUrl ?? null };
}

/** For event cards: the full cover plus a small copy of it made by storage. */
export async function signCardCover(admin: any, e: PublicEvent): Promise<PublicEvent> {
  if (!e.heroImageUrl?.startsWith("asset:")) return e;
  const [full, small] = await Promise.all([signCover(admin, e), admin.storage.from("certificate-assets").createSignedUrl(e.heroImageUrl.slice(6), 60 * 60 * 24 * 7, { transform: CARD_PICTURE })]);
  return { ...full, cardImageUrl: small.data?.signedUrl ?? null };
}

export const listPublicEvents = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("events").select("*, organizations(name)").eq("is_published", true).order("start_date");
  if (error) throw new Error("Events could not be loaded.");
  return Promise.all(data.map((r) => signCardCover(supabaseAdmin, mapEvent(r))));
});

/** Small, fast list for the home page: next few upcoming published events only. */
export const listFeaturedEvents = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin.from("events").select("*, organizations(name)").eq("is_published", true).gte("end_date", today).order("start_date").limit(4);
  if (error) throw new Error("Events could not be loaded.");
  let rows = data;
  if (rows.length < 4) {
    const past = await supabaseAdmin.from("events").select("*, organizations(name)").eq("is_published", true).lt("end_date", today).order("end_date", { ascending: false }).limit(4 - rows.length);
    if (!past.error) rows = [...rows, ...past.data];
  }
  return Promise.all(rows.map(async (r) => ({ ...(await signCardCover(supabaseAdmin, mapEvent(r))), isConcluded: r.end_date < today })));
});

type EventRow = Database["public"]["Tables"]["events"]["Row"] & { organizations: { name: string } | null };

/** Builds the event page exactly as visitors get it; the caller decides who may read the row (published for everyone, a draft only for its own team). */
export async function buildEventPage(admin: any, row: EventRow): Promise<PublicEvent> {
  const { data: ps } = await admin.from("event_paper_settings").select("enabled,deadline,tracks,word_limit").eq("event_id", row.id).maybeSingle();
  const papers = ps?.enabled ? { open: !ps.deadline || new Date(ps.deadline) > new Date(), deadline: ps.deadline ?? null, tracks: (Array.isArray(ps.tracks) ? ps.tracks : []).filter((t: unknown): t is string => typeof t === "string"), wordLimit: ps.word_limit ?? 300 } : null;
  const event = mapEvent(row);
  if (row.is_paid && row.online_fee_on_top) {
    const [{ rateReader }, { totalPercent }, own] = await Promise.all([import("./online-fee.server"), import("./convenience-fee"),
      admin.from("event_payout_settings").select("gateway_fee_percent,platform_fee_percent").eq("event_id", row.id).maybeSingle()]);
    event.fee = { ...event.fee, onlinePercent: totalPercent((await rateReader(admin))({ online_fee_on_top: true, event_payout_settings: own.data })) };
  }
  const speakers = Array.isArray(event.content.speakers) ? event.content.speakers : [];
  if (speakers.some((sp) => sp?.photo)) {
    const { signRefsBatch } = await import("./template-assets.server");
    const urls = await signRefsBatch(admin, speakers.map((sp) => sp.photo), 60 * 60 * 24 * 7);
    event.content = { ...event.content, speakers: speakers.map((sp) => ({ ...sp, photoUrl: sp.photo ? urls[sp.photo] ?? null : null })) };
  }
  const partners = readEventPartners(row.sponsors);
  if (partners.some((p) => p.logo)) {
    const { signRefsBatch } = await import("./template-assets.server");
    const urls = await signRefsBatch(admin, partners.map((p) => p.logo), 60 * 60 * 24 * 7);
    event.sponsors = partners.map((p) => ({ name: p.name, role: p.role, logoUrl: p.logo ? urls[p.logo] ?? null : null }));
  }
  return signCover(admin, { ...event, papers });
}

export const getPublicEvent = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(150) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("events").select("*, organizations(name)").eq("slug", data.slug).eq("is_published", true).maybeSingle();
    if (result.error || !result.data) return null;
    return buildEventPage(supabaseAdmin, result.data);
  });

export const verifyCertificate = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ certificateId: z.string().trim().min(8).max(24) }).parse(input))
  .handler(async ({ data }): Promise<CertificateVerification | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("participants")
      .select("id,email,certificate_id,event_id,name_english,name_devanagari,guardian_name,organization_or_school,designation_or_grade,certificate_hash_sha256,certificate_issued_at,issued_org_name,checkin_status,checkin_timestamp,participant_role,role_detail,issued_group_name,issued_group_role,events!inner(title,start_date,end_date,is_published,event_page_content,organizations!inner(name,tier))")
      .eq("certificate_id", data.certificateId.toUpperCase()).not("certificate_issued_at", "is", null).maybeSingle();
    if (result.error || !result.data || !hasIssuedCertificate(result.data.certificate_issued_at, result.data.certificate_hash_sha256) || !result.data.certificate_issued_at || !result.data.certificate_hash_sha256) return null;
    const event = result.data.events;
    const tpl = await supabaseAdmin.from("certificate_templates").select("orientation,background_image_url,canvas_schema")
      .eq("event_id", result.data.event_id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const { parseLayout } = await import("./certificate-template");
    const { resolveTemplate } = await import("./template-assets.server");
    const template = tpl.data ? await resolveTemplate(supabaseAdmin, {
      orientation: tpl.data.orientation === "portrait" ? "portrait" : "landscape",
      backgroundUrl: tpl.data.background_image_url, layout: parseLayout(tpl.data.canvas_schema),
    }) : null;
    const roleWith = await (await import("./paper-link.server")).certificatePartners(supabaseAdmin, result.data);
    const includePersonal = certificatePersonalEnabled(template, Boolean(result.data.guardian_name?.trim()));
    const groupShown = certificateGroupDisplay(template);
    return { certificateId: result.data.certificate_id, participantName: result.data.name_english,
      participantNameLocal: result.data.name_devanagari, eventTitle: event.title, eventDate: event.start_date, eventEndDate: (event as any).end_date ?? null,
      organizationName: result.data.issued_org_name ?? event.organizations.name, certificateHash: result.data.certificate_hash_sha256, poweredBy: event.organizations.tier === "free_community",
      issuedAt: result.data.certificate_issued_at, checkinStatus: result.data.checkin_status, checkinTimestamp: result.data.checkin_timestamp,
      guardianName: includePersonal ? result.data.guardian_name : null, recipientOrganization: includePersonal ? result.data.organization_or_school : null, designation: includePersonal ? result.data.designation_or_grade : null,
      groupName: groupShown === "off" ? null : result.data.issued_group_name, groupRole: groupShown === "name_role" ? result.data.issued_group_role : null,
      role: result.data.participant_role, roleDetail: result.data.role_detail, roleWith, template, certificateBatch: readCertificateBatch(event.event_page_content) };
  });

/** Public, read-only plan limits set by the SuperAdmin (numbers only, no other settings). */
export const getPublicPlanLimits = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("platform_settings").select("default_free_tier_monthly_quota, default_pay_per_event_quota, default_conference_pro_quota, default_institutional_pro_quota, default_enterprise_quota, price_pay_per_event_inr, price_conference_pro_inr, price_institutional_pro_inr").eq("id", "global_config").maybeSingle();
  return { free: data?.default_free_tier_monthly_quota ?? null, payPerEvent: data?.default_pay_per_event_quota ?? null, conferencePro: data?.default_conference_pro_quota ?? null, pro: data?.default_institutional_pro_quota ?? null, enterprise: data?.default_enterprise_quota ?? null,
    pricePayPerEvent: data?.price_pay_per_event_inr ?? null, priceConferencePro: data?.price_conference_pro_inr ?? null, pricePro: data?.price_institutional_pro_inr ?? null };
});
