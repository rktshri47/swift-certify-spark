import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scopeFor } from "./wallet.functions";
import { LANGUAGE_CODES, resolveLanguages } from "./languages";

const TIERS = ["free_community", "pay_per_event", "institutional_pro", "enterprise"] as const;
const packSchema = z.object({ amount_inr: z.number().int().min(1).max(1000000), credits: z.number().int().min(1).max(10000000), bonus_label: z.string().max(40) });

async function requirePlatformAdmin(context: any) {
  const s = await scopeFor(context);
  if (!s.platformAdmin) throw new Error("Platform administrator access is required.");
  return s;
}
function monthStartIST() {
  const now = new Date(Date.now() + 5.5 * 3600 * 1000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 3600 * 1000).toISOString();
}

export const getAdminSettings = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const { data, error } = await s.supabaseAdmin.from("platform_settings").select("*").eq("id", "global_config").single();
  if (error) throw new Error("Settings could not be loaded.");
  return { free: data.default_free_tier_monthly_quota, payPerEvent: data.default_pay_per_event_quota, pro: data.default_institutional_pro_quota,
    pricePayPerEvent: data.price_pay_per_event_inr, pricePro: data.price_institutional_pro_inr, welcomeCredits: data.default_welcome_ai_credits, souvenirCredits: data.souvenir_credits_per_abstract, autofillCredits: data.abstract_autofill_credits,
    enterprise: data.default_enterprise_quota, rate: Number(data.credit_to_inr_rate), packs: data.credit_recharge_packs as z.infer<typeof packSchema>[], languages: resolveLanguages(null, (data as any).default_languages) };
});

export const saveAdminSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ free: z.number().int().min(0).max(100000), payPerEvent: z.number().int().min(0).max(100000), pro: z.number().int().min(0).max(100000),
    pricePayPerEvent: z.number().int().min(0).max(10000000), pricePro: z.number().int().min(0).max(10000000), welcomeCredits: z.number().int().min(0).max(1000), souvenirCredits: z.number().int().min(0).max(1000), autofillCredits: z.number().int().min(0).max(1000),
    enterprise: z.number().int().min(0).max(1000000), rate: z.number().min(0.1).max(10), packs: z.array(packSchema).min(1).max(6), languages: z.array(z.enum(LANGUAGE_CODES)).min(1).max(3).refine((a) => new Set(a).size === a.length, "Pick different languages.") }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { error } = await s.supabaseAdmin.from("platform_settings").update({ default_free_tier_monthly_quota: data.free, default_pay_per_event_quota: data.payPerEvent,
      price_pay_per_event_inr: data.pricePayPerEvent, price_institutional_pro_inr: data.pricePro, default_welcome_ai_credits: data.welcomeCredits, souvenir_credits_per_abstract: data.souvenirCredits, abstract_autofill_credits: data.autofillCredits,
      default_institutional_pro_quota: data.pro, default_enterprise_quota: data.enterprise, credit_to_inr_rate: data.rate, credit_recharge_packs: data.packs, default_languages: data.languages } as any).eq("id", "global_config");
    if (error) throw new Error("Settings could not be saved.");
    await s.supabaseAdmin.from("audit_logs").insert({ action: "platform_settings_updated", performed_by: context.userId, metadata: data } as any);
    return { ok: true };
  });

export const getOrganizationsAdmin = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const { data: orgs } = await s.supabaseAdmin.from("organizations").select("id,name,slug,primary_email,is_verified,tier,wallet_balance_credits,custom_certificate_quota,custom_rate_per_credit,parent_organization_id").order("name");
  const { data: used } = await s.supabaseAdmin.from("participants").select("events!inner(organization_id)").gte("certificate_issued_at", monthStartIST());
  const { data: st } = await s.supabaseAdmin.from("platform_settings").select("*").eq("id", "global_config").single();
  const counts = new Map<string, number>();
  for (const u of used ?? []) counts.set(u.events.organization_id, (counts.get(u.events.organization_id) ?? 0) + 1);
  const defaults = { free_community: st?.default_free_tier_monthly_quota ?? 0, pay_per_event: st?.default_pay_per_event_quota ?? 0,
    institutional_pro: st?.default_institutional_pro_quota ?? 0, enterprise: st?.default_enterprise_quota ?? 0 };
  return { defaults, rate: Number(st?.credit_to_inr_rate ?? 1), orgs: (orgs ?? []).map((o) => ({ ...o, usedThisMonth: counts.get(o.id) ?? 0 })) };
});

export const updateOrganizationPlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), tier: z.enum(TIERS), customQuota: z.number().int().min(0).max(1000000).nullable(), customRate: z.number().min(0.1).max(10).nullable(), reason: z.string().trim().max(200).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { data: before } = await s.supabaseAdmin.from("organizations").select("tier,custom_certificate_quota,custom_rate_per_credit").eq("id", data.organizationId).single();
    const { error } = await s.supabaseAdmin.from("organizations").update({ tier: data.tier, custom_certificate_quota: data.customQuota, custom_rate_per_credit: data.customRate }).eq("id", data.organizationId);
    if (error) throw new Error("Organization could not be saved.");
    await s.supabaseAdmin.from("audit_logs").insert({ action: "organization_plan_updated", organization_id: data.organizationId, performed_by: context.userId, metadata: { ...data, before } } as any);
    return { ok: true };
  });

export const adjustWalletCredits = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), credits: z.number().int().min(-1000000).max(1000000).refine((n) => n !== 0), reason: z.string().trim().min(3).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { data: balance, error } = await s.supabaseAdmin.rpc("adjust_wallet", { _org: data.organizationId, _credits: data.credits, _reason: data.reason });
    if (error) return { ok: false as const, message: "Balance cannot go below zero." };
    await s.supabaseAdmin.from("audit_logs").insert({ action: "wallet_adjusted", performed_by: context.userId, metadata: data } as any);
    return { ok: true as const, balance };
  });

export { monthStartIST };

export const createOrganization = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ name: z.string().trim().min(2).max(120), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
    email: z.string().trim().toLowerCase().email(), mobile: z.string().regex(/^\+[1-9]\d{7,14}$/), tier: z.enum(TIERS) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { data: row, error } = await s.supabaseAdmin.from("organizations").insert({ name: data.name, slug: data.slug, primary_email: data.email, primary_mobile: data.mobile, tier: data.tier }).select("id").single();
    if (error) return { ok: false as const, message: error.code === "23505" ? "That web address is already taken." : "Organization could not be created." };
    await s.supabaseAdmin.from("audit_logs").insert({ action: "organization_created", performed_by: context.userId, metadata: { organizationId: row.id, ...data } } as any);
    return { ok: true as const, id: row.id };
  });

export const setOrganizationVerified = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), verified: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { error } = await s.supabaseAdmin.from("organizations").update({ is_verified: data.verified }).eq("id", data.organizationId);
    if (error) throw new Error("Could not update.");
    await s.supabaseAdmin.from("audit_logs").insert({ action: "organization_verified_changed", performed_by: context.userId, metadata: data } as any);
    return { ok: true };
  });

/** Attach a branch to its HQ (or detach with null). The database trigger keeps the tree one level deep. */
export const setOrganizationParent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), parentId: z.string().uuid().nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { error } = await s.supabaseAdmin.from("organizations").update({ parent_organization_id: data.parentId }).eq("id", data.organizationId);
    if (error) return { ok: false as const, message: error.message.includes("HQ") || error.message.includes("branch") ? error.message : "Could not link the organization." };
    await s.supabaseAdmin.from("audit_logs").insert({ action: "organization_parent_changed", organization_id: data.organizationId, performed_by: context.userId, metadata: data } as any);
    return { ok: true as const };
  });

export const getPlatformOverview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const db = s.supabaseAdmin;
  const month = monthStartIST();
  const now = new Date().toISOString();
  const head = { count: "exact" as const, head: true };
  const [orgs, events, live, people, certsMonth, certsAll, leads, recharges, audit] = await Promise.all([
    db.from("organizations").select("id,name,tier,wallet_balance_credits,is_verified,created_at").order("created_at", { ascending: false }),
    db.from("events").select("id", head),
    db.from("events").select("id", head).eq("is_published", true).eq("is_completed", false).lte("start_date", now),
    db.from("participants").select("id", head),
    db.from("participants").select("id", head).gte("certificate_issued_at", month),
    db.from("participants").select("id", head).not("certificate_issued_at", "is", null),
    db.from("enterprise_enquiries").select("id,institution_name,contact_name,status,created_at").eq("status", "new").order("created_at", { ascending: false }).limit(5),
    db.from("wallet_transactions").select("amount_minor").eq("transaction_type", "recharge").gte("created_at", month),
    db.from("audit_logs").select("id,action,created_at,organization_id").order("created_at", { ascending: false }).limit(8),
  ]);
  const list = orgs.data ?? [];
  const tiers: Record<string, number> = {};
  for (const o of list) tiers[o.tier] = (tiers[o.tier] ?? 0) + 1;
  const revenueInr = Math.round((recharges.data ?? []).reduce((a, r) => a + (r.amount_minor ?? 0), 0) / 100);
  const walletTotal = list.reduce((a, o) => a + Number(o.wallet_balance_credits ?? 0), 0);
  const since = new Date(); since.setMonth(since.getMonth() - 5); since.setDate(1); since.setHours(0, 0, 0, 0);
  const { data: issued } = await db.from("participants").select("certificate_issued_at").gte("certificate_issued_at", since.toISOString()).limit(100000);
  const trend: { label: string; count: number }[] = [];
  for (let i = 0; i < 6; i++) { const d = new Date(since); d.setMonth(since.getMonth() + i); trend.push({ label: d.toLocaleDateString("en-IN", { month: "short" }), count: 0 }); }
  for (const p of issued ?? []) { const d = new Date(p.certificate_issued_at as string); const idx = (d.getFullYear() - since.getFullYear()) * 12 + d.getMonth() - since.getMonth(); if (trend[idx]) trend[idx].count++; }
  return {
    walletTotal, trend,
    orgCount: list.length, tiers, eventCount: events.count ?? 0, liveEvents: live.count ?? 0, participants: people.count ?? 0,
    certsMonth: certsMonth.count ?? 0, certsAll: certsAll.count ?? 0, revenueInr,
    lowBalance: list.filter((o) => Number(o.wallet_balance_credits) < 20).slice(0, 5).map((o) => ({ id: o.id, name: o.name, balance: Number(o.wallet_balance_credits) })),
    unverified: list.filter((o) => !o.is_verified).length,
    recentOrgs: list.slice(0, 5).map((o) => ({ id: o.id, name: o.name, tier: o.tier, createdAt: o.created_at })),
    leads: leads.data ?? [], audit: audit.data ?? [],
  };
});

/** SuperAdmin directory: every organization with its plan, wallet and events (with registration counts). */
export const getPlatformDirectory = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const db = s.supabaseAdmin;
  const [orgs, events, people] = await Promise.all([
    db.from("organizations").select("id,name,primary_email,tier,wallet_balance_credits,is_verified").order("name"),
    db.from("events").select("id,title,organization_id,start_date,end_date,is_completed,is_published,venue_name").order("start_date", { ascending: false }),
    db.from("participants").select("event_id,certificate_issued_at").limit(100000),
  ]);
  const reg = new Map<string, number>(); const certs = new Map<string, number>();
  for (const p of people.data ?? []) { reg.set(p.event_id, (reg.get(p.event_id) ?? 0) + 1); if (p.certificate_issued_at) certs.set(p.event_id, (certs.get(p.event_id) ?? 0) + 1); }
  const now = Date.now();
  const statusOf = (e: { is_published: boolean; is_completed: boolean; start_date: string; end_date: string }): "live" | "upcoming" | "completed" | "draft" =>
    !e.is_published && !e.is_completed ? "draft" : e.is_completed || new Date(e.end_date).getTime() < now ? "completed" : new Date(e.start_date).getTime() <= now ? "live" : "upcoming";
  const orgName = new Map((orgs.data ?? []).map((o) => [o.id, o.name]));
  const allEvents = (events.data ?? []).map((e) => ({ id: e.id, title: e.title, organizationId: e.organization_id, organizationName: orgName.get(e.organization_id) ?? "—",
    startDate: e.start_date, venue: e.venue_name, status: statusOf(e), registered: reg.get(e.id) ?? 0, certificates: certs.get(e.id) ?? 0 }));
  return {
    events: allEvents,
    orgs: (orgs.data ?? []).map((o) => {
      const ev = allEvents.filter((e) => e.organizationId === o.id);
      return { id: o.id, name: o.name, email: o.primary_email, tier: o.tier, wallet: Number(o.wallet_balance_credits ?? 0), verified: o.is_verified,
        eventCount: ev.length, liveCount: ev.filter((e) => e.status === "live").length, certificates: ev.reduce((a, e) => a + e.certificates, 0), events: ev };
    }),
  };
});
