import { createServerFn } from "@tanstack/react-start";
import { isEventOver } from "@/lib/event-dates";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scopeFor } from "./wallet.functions";
import { LANGUAGE_CODES, MAX_LANGUAGES, resolveLanguages } from "./languages";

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
  return { free: data.default_free_tier_monthly_quota, payPerEvent: data.default_pay_per_event_quota, conferencePro: data.default_conference_pro_quota, pro: data.default_institutional_pro_quota,
    pricePayPerEvent: data.price_pay_per_event_inr, priceConferencePro: data.price_conference_pro_inr, pricePro: data.price_institutional_pro_inr, welcomeCredits: data.default_welcome_ai_credits, souvenirCredits: data.souvenir_credits_per_abstract, autofillCredits: data.abstract_autofill_credits, coverCredits: data.souvenir_cover_credits,
    enterprise: data.default_enterprise_quota, rate: Number(data.credit_to_inr_rate), packs: data.credit_recharge_packs as z.infer<typeof packSchema>[], languages: resolveLanguages(null, (data as any).default_languages), gatewayFee: Number((data as any).default_gateway_fee_percent ?? 2.36), serviceFee: Number((data as any).default_platform_fee_percent ?? 0), certCredits: Number((data as any).credits_per_certificate ?? 1) };
});

/** Only platform staff may read infrastructure failures; never included in organizer payloads. */
export const getPlatformAiStatus = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const { readAiService } = await import("./ai-service.server");
  return { observations: await readAiService(s.supabaseAdmin) };
});

export const saveAdminSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ free: z.number().int().min(0).max(100000), payPerEvent: z.number().int().min(0).max(100000), conferencePro: z.number().int().min(0).max(100000), pro: z.number().int().min(0).max(100000),
    pricePayPerEvent: z.number().int().min(0).max(10000000), priceConferencePro: z.number().int().min(0).max(10000000), pricePro: z.number().int().min(0).max(10000000), welcomeCredits: z.number().int().min(0).max(1000), souvenirCredits: z.number().int().min(0).max(1000), autofillCredits: z.number().int().min(0).max(1000), coverCredits: z.number().int().min(0).max(1000),
    enterprise: z.number().int().min(0).max(1000000), rate: z.number().min(0.1).max(10), packs: z.array(packSchema).min(1).max(6), languages: z.array(z.enum(LANGUAGE_CODES)).min(1).max(MAX_LANGUAGES).refine((a) => new Set(a).size === a.length, "Pick different languages."), gatewayFee: z.number().min(0).max(10), serviceFee: z.number().min(0).max(30), certCredits: z.number().int().min(0).max(100) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { error } = await s.supabaseAdmin.from("platform_settings").update({ default_free_tier_monthly_quota: data.free, default_pay_per_event_quota: data.payPerEvent, default_conference_pro_quota: data.conferencePro,
      price_pay_per_event_inr: data.pricePayPerEvent, price_conference_pro_inr: data.priceConferencePro, price_institutional_pro_inr: data.pricePro, default_welcome_ai_credits: data.welcomeCredits, souvenir_credits_per_abstract: data.souvenirCredits, abstract_autofill_credits: data.autofillCredits, souvenir_cover_credits: data.coverCredits,
      default_institutional_pro_quota: data.pro, default_enterprise_quota: data.enterprise, credit_to_inr_rate: data.rate, credit_recharge_packs: data.packs, default_languages: data.languages, default_gateway_fee_percent: data.gatewayFee, default_platform_fee_percent: data.serviceFee, credits_per_certificate: data.certCredits } as any).eq("id", "global_config");
    if (error) throw new Error("Settings could not be saved.");
    await s.supabaseAdmin.from("audit_logs").insert({ action: "platform_settings_updated", performed_by: context.userId, metadata: data } as any);
    return { ok: true };
  });

export const getOrganizationsAdmin = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(s.supabaseAdmin);
  const { data: orgs } = await s.supabaseAdmin.from("organizations").select("id,name,slug,primary_email,is_verified,tier,wallet_balance_credits,custom_certificate_quota,custom_rate_per_credit,plan_started_at,plan_expires_at,lapsed_tier").order("name");
  const { data: used } = await s.supabaseAdmin.from("participants").select("events!inner(organization_id)").gte("certificate_issued_at", monthStartIST());
  const { data: st } = await s.supabaseAdmin.from("platform_settings").select("*").eq("id", "global_config").single();
  const counts = new Map<string, number>();
  for (const u of used ?? []) counts.set(u.events.organization_id, (counts.get(u.events.organization_id) ?? 0) + 1);
  const { countsPerEvent } = await import("./quota"); const { certificatesUsed, allowanceEvent } = await import("./quota.server");
  const eventScopes = new Map<string, Awaited<ReturnType<typeof allowanceEvent>>>();
  await Promise.all((orgs ?? []).filter((o) => countsPerEvent(o.tier)).map(async (o) => { const ev = await allowanceEvent(s.supabaseAdmin, o.id, o.tier); eventScopes.set(o.id, ev); counts.set(o.id, await certificatesUsed(s.supabaseAdmin, o.id, o.tier, ev?.id)); }));
  const defaults = { free_community: st?.default_free_tier_monthly_quota ?? 0, pay_per_event: st?.default_pay_per_event_quota ?? 0, conference_pro: st?.default_conference_pro_quota ?? 0,
    institutional_pro: st?.default_institutional_pro_quota ?? 0, enterprise: st?.default_enterprise_quota ?? 0 };
  return { defaults, rate: Number(st?.credit_to_inr_rate ?? 1), orgs: (orgs ?? []).map((o) => ({ ...o, usedThisMonth: counts.get(o.id) ?? 0, allowanceEvent: eventScopes.get(o.id) ?? null })) };
});

export const updateOrganizationPlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), tier: z.enum(TIERS), customQuota: z.number().int().min(0).max(1000000).nullable(), customRate: z.number().min(0.1).max(10).nullable(), validTill: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), reason: z.string().trim().max(200).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requirePlatformAdmin(context);
    const { data: before } = await s.supabaseAdmin.from("organizations").select("tier,custom_certificate_quota,custom_rate_per_credit,plan_started_at,plan_expires_at").eq("id", data.organizationId).single();
    const { isTimedTier, endOfIndiaDay, addOneYear } = await import("./plan-validity");
    // Yearly and custom plans always carry an end date: the chosen day, else the running one, else one year from today.
    const now = new Date(); const timed = isTimedTier(data.tier); const samePlan = before?.tier === data.tier;
    const till = !timed ? null : data.validTill ? endOfIndiaDay(data.validTill) : samePlan && before?.plan_expires_at ? new Date(before.plan_expires_at) : addOneYear(now);
    if (till && till.getTime() <= now.getTime()) throw new Error("Valid till must be a future date.");
    const { error } = await s.supabaseAdmin.from("organizations").update({ tier: data.tier, custom_certificate_quota: data.customQuota, custom_rate_per_credit: data.customRate,
      plan_started_at: !timed ? null : samePlan && before?.plan_started_at ? before.plan_started_at : now.toISOString(), plan_expires_at: till ? till.toISOString() : null, lapsed_tier: null }).eq("id", data.organizationId);
    if (error) throw new Error("Organization could not be saved.");
    await s.supabaseAdmin.from("audit_logs").insert({ action: "organization_plan_updated", organization_id: data.organizationId, performed_by: context.userId, metadata: { ...data, validTill: till ? till.toISOString() : null, before } } as any);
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
    !e.is_published && !e.is_completed ? "draft" : e.is_completed || isEventOver(e.start_date, e.end_date, now) ? "completed" : new Date(e.start_date).getTime() <= now ? "live" : "upcoming";
  const orgName = new Map((orgs.data ?? []).map((o) => [o.id, o.name]));
  const allEvents = (events.data ?? []).map((e) => ({ id: e.id, title: e.title, organizationId: e.organization_id, organizationName: orgName.get(e.organization_id) ?? "—",
    startDate: e.start_date, endDate: (e as any).end_date as string | null, venue: e.venue_name, status: statusOf(e), registered: reg.get(e.id) ?? 0, certificates: certs.get(e.id) ?? 0 }));
  return {
    events: allEvents,
    orgs: (orgs.data ?? []).map((o) => {
      const ev = allEvents.filter((e) => e.organizationId === o.id);
      return { id: o.id, name: o.name, email: o.primary_email, tier: o.tier, wallet: Number(o.wallet_balance_credits ?? 0), verified: o.is_verified,
        eventCount: ev.length, liveCount: ev.filter((e) => e.status === "live").length, certificates: ev.reduce((a, e) => a + e.certificates, 0), events: ev };
    }),
  };
});

/** SuperAdmin Revenue: every real payment to the platform plus our commission on organizer fee collections. */
export const getRevenueReport = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requirePlatformAdmin(context);
  const db = s.supabaseAdmin as any;
  const { kindOf, monthlyRevenue, growthPercent, GST_RATE } = await import("./revenue");
  const [tx, orgs, st, fees, paid, cancelled] = await Promise.all([
    db.from("wallet_transactions").select("id,organization_id,amount_minor,credits,description,provider_reference,invoice_number,created_at,payment_provider").eq("transaction_type", "recharge").eq("payment_provider", "razorpay").order("created_at", { ascending: false }).limit(5000),
    db.from("organizations").select("id,name,tier,wallet_balance_credits"),
    db.from("platform_settings").select("default_gateway_fee_percent,default_platform_fee_percent").eq("id", "global_config").maybeSingle(),
    db.from("event_payout_settings").select("event_id,platform_fee_percent"),
    db.from("participants").select("event_id,amount_paid_inr,convenience_fee_inr,payment_received_at,created_at").eq("payment_status", "paid").eq("payment_mode", "online").limit(50000),
    db.rpc("cancelled_payment_revenue"),
  ]);
  const gatewayFeePercent = Number(st.data?.default_gateway_fee_percent ?? 2.36);
  const defaultCommission = Number(st.data?.default_platform_fee_percent ?? 0);
  const feeOf = new Map<string, number>((fees.data ?? []).filter((f: any) => f.platform_fee_percent != null).map((f: any) => [f.event_id, Number(f.platform_fee_percent)]));
  const orgName = new Map<string, string>((orgs.data ?? []).map((o: any) => [o.id, o.name]));
  type LedgerRow = { id: string; at: string; org: string; organizationId: string; kind: "plan" | "recharge"; description: string; paymentId: string | null; invoiceNumber: string | null; amountInr: number; gst: number };
  const ledger: LedgerRow[] = (tx.data ?? []).map((t: any): LedgerRow => {
    const amountInr = Number(t.amount_minor ?? 0) / 100;
    return { id: t.id as string, at: t.created_at as string, org: orgName.get(t.organization_id) ?? "—", organizationId: t.organization_id as string, kind: kindOf(t.description), description: (t.description ?? "").replace(/\s*\(payment [^)]+\)/, "") as string,
      paymentId: (t.description?.match(/payment (pay_[A-Za-z0-9]+)/)?.[1] ?? null) as string | null, invoiceNumber: t.invoice_number as string | null, amountInr, gst: Math.round((amountInr - amountInr / (1 + GST_RATE)) * 100) / 100 };
  });
  if (cancelled.error) throw new Error("Cancelled payment revenue could not be loaded.");
  let feesCollected = (cancelled.data ?? []).reduce((sum: number, r: any) => sum + Number(r.fees_collected), 0);
  const commissions = (paid.data ?? []).map((p: any) => {
    const amt = Number(p.amount_paid_inr ?? 0); feesCollected += amt;
    return { kind: "commission" as const, amountInr: Math.round((amt + Number(p.convenience_fee_inr ?? 0)) * (feeOf.get(p.event_id) ?? defaultCommission)) / 100, at: (p.payment_received_at ?? p.created_at) as string };
  }).filter((c: { amountInr: number }) => c.amountInr > 0);
  const archivedCommissions = (cancelled.data ?? []).map((r: any) => ({ kind: "commission" as const, amountInr: Number(r.amount_inr), at: r.at as string }));
  const months = monthlyRevenue([...ledger.map((l: any) => ({ kind: l.kind, amountInr: l.amountInr, at: l.at })), ...commissions, ...archivedCommissions], gatewayFeePercent, new Date(), 12);
  const total = months.reduce((a, m) => ({ gross: a.gross + m.gross, net: a.net + m.net, gst: a.gst + m.gst, fee: a.fee + m.gatewayFee }), { gross: 0, net: 0, gst: 0, fee: 0 });
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const payers = new Set(ledger.map((l: any) => l.organizationId));
  const cur = months[0], prev = months[1];
  return {
    months, ledger: ledger.slice(0, 500), gatewayFeePercent, defaultCommission, feesCollected: r2(feesCollected),
    totals: { gross: r2(total.gross), net: r2(total.net), gst: r2(total.gst), gatewayFee: r2(total.fee) },
    thisMonth: { gross: cur?.gross ?? 0, net: cur?.net ?? 0, growth: (prev?.net ?? 0) >= 100 ? growthPercent(cur?.net ?? 0, prev?.net ?? 0) : null },
    payingOrgs: payers.size, orgCount: (orgs.data ?? []).length,
    creditsOutstanding: (orgs.data ?? []).reduce((a: number, o: any) => a + Number(o.wallet_balance_credits ?? 0), 0),
  };
});
