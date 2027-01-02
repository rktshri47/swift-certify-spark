import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type HistoryRow = { id: string; organization_id: string; credits: number; amount_minor: number | null; transaction_type: string; payment_provider: string | null; provider_reference: string | null; description: string | null; created_at: string; invoice_number: string | null };
type Pack = { amount_inr: number; credits: number; bonus_label: string };

export async function scopeFor(context: { supabase: any; userId: string }) {
  const { data: roles } = await context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString();
  const { data: v } = await supabaseAdmin.from("otp_challenges").select("id").eq("user_id", context.userId)
    .in("purpose", ["staff_auth", "workspace_mobile"]).not("consumed_at", "is", null).gte("consumed_at", since).limit(1).maybeSingle();
  if (!roles?.length || !v) throw new Error("Staff verification is required.");
  const platformAdmin = roles.some((r: any) => r.role === "platform_admin");
  const orgIds: string[] = roles.filter((r: any) => (r.role === "org_admin" || r.role === "event_manager") && r.organization_id).map((r: any) => r.organization_id);
  return { supabaseAdmin, platformAdmin, orgIds };
}

export const getWallet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const s = await scopeFor(context);
    let q = s.supabaseAdmin.from("organizations").select("id,name,wallet_balance_credits,tier,custom_certificate_quota").order("name");
    if (!s.platformAdmin) { if (!s.orgIds.length) return { demo: true, orgs: [], packs: [], history: [], platformAdmin: false, myOrgIds: [] as string[] }; q = q.in("id", s.orgIds); }
    const [{ data: orgs }, { data: settings }] = await Promise.all([q,
      s.supabaseAdmin.from("platform_settings").select("*").eq("id", "global_config").single()]);
    const ids = (orgs ?? []).map((o) => o.id);
    const { data: history } = ids.length ? await (s.supabaseAdmin as any).from("wallet_transactions")
      .select("id,organization_id,credits,amount_minor,transaction_type,payment_provider,provider_reference,description,created_at,invoice_number")
      .in("organization_id", ids).order("created_at", { ascending: false }).limit(50) as { data: HistoryRow[] | null } : { data: [] as HistoryRow[] };
    const now = new Date(Date.now() + 5.5 * 3600 * 1000);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 3600 * 1000).toISOString();
    const { data: used } = ids.length ? await s.supabaseAdmin.from("participants").select("events!inner(organization_id)").in("events.organization_id", ids).gte("certificate_issued_at", monthStart) : { data: [] };
    const counts = new Map<string, number>();
    for (const u of (used ?? []) as any[]) counts.set(u.events.organization_id, (counts.get(u.events.organization_id) ?? 0) + 1);
    const def = settings ? { free_community: settings.default_free_tier_monthly_quota, pay_per_event: settings.default_pay_per_event_quota, conference_pro: settings.default_conference_pro_quota, institutional_pro: settings.default_institutional_pro_quota, enterprise: settings.default_enterprise_quota } : { free_community: 0, pay_per_event: 0, conference_pro: 0, institutional_pro: 0, enterprise: 0 };
    const { countsPerEvent, effectiveQuota } = await import("./quota"); const { certificatesUsed, allowanceEvent } = await import("./quota.server");
    const eventScopes = new Map<string, Awaited<ReturnType<typeof allowanceEvent>>>();
    await Promise.all((orgs ?? []).filter((o) => countsPerEvent(o.tier)).map(async (o) => { const ev = await allowanceEvent(s.supabaseAdmin, o.id, o.tier); eventScopes.set(o.id, ev); counts.set(o.id, await certificatesUsed(s.supabaseAdmin, o.id, o.tier, ev?.id)); }));
    const enriched = (orgs ?? []).map((o) => { const quota = effectiveQuota(o.tier, o.custom_certificate_quota, def, eventScopes.get(o.id)?.event_level); const u = counts.get(o.id) ?? 0; return { id: o.id, name: o.name, tier: o.tier, wallet_balance_credits: o.wallet_balance_credits, quota, allowanceEvent: eventScopes.get(o.id) ?? null, used: u, freeLeft: Math.max(0, quota - u) }; });
    return { demo: !process.env["RAZORPAY_KEY_SECRET"], orgs: enriched, packs: (settings?.credit_recharge_packs ?? []) as Pack[], history: history ?? [], platformAdmin: s.platformAdmin, myOrgIds: s.orgIds };
  });

async function walletScope(context: { supabase: any; userId: string }, organizationId: string) {
  const s = await scopeFor(context);
  if (!s.platformAdmin && !s.orgIds.includes(organizationId)) throw new Error("Not allowed.");
  return s.supabaseAdmin;
}

/** Every credit ever added to and used from one organization's wallet. */
export const getWalletTotals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await walletScope(context, data.organizationId);
    const { data: rows, error } = await db.rpc("wallet_totals", { _org: data.organizationId });
    if (error) throw new Error("Wallet totals could not be loaded.");
    return { added: Number(rows?.[0]?.added ?? 0), used: Number(rows?.[0]?.used ?? 0) };
  });

const HISTORY_PAGE = 25;
export const getWalletHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), kind: z.enum(["added", "used", "plans"]).optional(), offset: z.number().int().min(0) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await walletScope(context, data.organizationId);
    let q = db.from("wallet_transactions").select("id,credits,amount_minor,transaction_type,description,created_at,invoice_number", { count: "exact" }).eq("organization_id", data.organizationId);
    if (data.kind === "added") q = q.gt("credits", 0);
    if (data.kind === "used") q = q.lt("credits", 0);
    if (data.kind === "plans") q = q.eq("credits", 0);
    const { data: rows, error, count } = await q.order("created_at", { ascending: false }).order("id").range(data.offset, data.offset + HISTORY_PAGE - 1);
    if (error) throw new Error("Wallet history could not be loaded.");
    const next = data.offset + rows.length;
    return { rows: rows.map((r) => ({ ...r, credits: Number(r.credits) })), nextOffset: rows.length > 0 && next < (count ?? 0) ? next : null };
  });

export const createRechargeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), packIndex: z.number().int().min(0).max(10) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scopeFor(context);
    if (!s.platformAdmin && !s.orgIds.includes(data.organizationId)) throw new Error("Not allowed.");
    const { data: settings } = await s.supabaseAdmin.from("platform_settings").select("credit_recharge_packs").eq("id", "global_config").single();
    const pack = ((settings?.credit_recharge_packs ?? []) as Pack[])[data.packIndex];
    if (!pack) throw new Error("Pack not found.");
    const { razorpayKeys, createRazorpayOrder } = await import("./razorpay.server");
    if (razorpayKeys()) {
      const o = await createRazorpayOrder(pack.amount_inr, `wallet_${data.organizationId.slice(0, 8)}_${Date.now()}`, { kind: "wallet", organizationId: data.organizationId, packIndex: String(data.packIndex), credits: String(pack.credits) });
      return { ...o, amountInr: pack.amount_inr, credits: pack.credits, demo: false };
    }
    return { orderId: `demo_order_${crypto.randomUUID().slice(0, 12)}`, amountInr: pack.amount_inr, credits: pack.credits, demo: true, keyId: "", amountPaise: 0 };
  });

export const confirmLiveRecharge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ orderId: z.string().min(5).max(60), paymentId: z.string().min(5).max(60), signature: z.string().min(10).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scopeFor(context);
    const { verifyRazorpayPayment } = await import("./razorpay.server");
    const v = await verifyRazorpayPayment(data);
    const orgId = v.notes["organizationId"]; const credits = Number(v.notes["credits"] ?? 0);
    if (v.notes["kind"] !== "wallet" || !orgId || !credits) throw new Error("Payment could not be verified.");
    if (!s.platformAdmin && !s.orgIds.includes(orgId)) throw new Error("Not allowed.");
    const dup = await s.supabaseAdmin.from("wallet_transactions").select("id").eq("provider_reference", data.orderId).maybeSingle();
    if (dup.data) return { ok: true, credits };
    const { data: org } = await s.supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", orgId).single();
    if (!org) throw new Error("Organization not found.");
    const ins = await s.supabaseAdmin.from("wallet_transactions").insert({ organization_id: orgId, credits, amount_minor: Math.round(v.amountInr * 100),
      currency: "INR", transaction_type: "recharge", payment_provider: "razorpay", provider_reference: data.orderId, description: `Recharge: ${credits} credits (payment ${data.paymentId})` }).select("id").single();
    if (ins.error) return { ok: true, credits };
    await s.supabaseAdmin.from("organizations").update({ wallet_balance_credits: org.wallet_balance_credits + credits }).eq("id", orgId);
    await s.supabaseAdmin.from("audit_logs").insert({ action: "wallet_recharge", performed_by: context.userId, organization_id: orgId, metadata: { orderId: data.orderId, paymentId: data.paymentId, credits, amountInr: v.amountInr } } as any);
    const { emailInvoice } = await import("./invoice.server");
    await emailInvoice(s.supabaseAdmin, ins.data.id, new URL(getRequest().url).origin);
    return { ok: true, credits };
  });

export const confirmDemoPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), packIndex: z.number().int().min(0).max(10), orderId: z.string().regex(/^demo_order_[a-f0-9-]{12}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    if (process.env["RAZORPAY_KEY_SECRET"]) throw new Error("Demo payments are disabled.");
    const s = await scopeFor(context);
    if (!s.platformAdmin && !s.orgIds.includes(data.organizationId)) throw new Error("Not allowed.");
    const { data: settings } = await s.supabaseAdmin.from("platform_settings").select("credit_recharge_packs").eq("id", "global_config").single();
    const pack = ((settings?.credit_recharge_packs ?? []) as Pack[])[data.packIndex];
    if (!pack) throw new Error("Pack not found.");
    const dup = await s.supabaseAdmin.from("wallet_transactions").select("id").eq("provider_reference", data.orderId).maybeSingle();
    if (dup.data) return { ok: true };
    const { data: org } = await s.supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", data.organizationId).single();
    if (!org) throw new Error("Organization not found.");
    await s.supabaseAdmin.from("wallet_transactions").insert({ organization_id: data.organizationId, credits: pack.credits, amount_minor: pack.amount_inr * 100,
      currency: "INR", transaction_type: "recharge", payment_provider: "razorpay_demo", provider_reference: data.orderId, description: `Demo recharge: ${pack.credits} credits` });
    await s.supabaseAdmin.from("organizations").update({ wallet_balance_credits: org.wallet_balance_credits + pack.credits }).eq("id", data.organizationId);
    await s.supabaseAdmin.from("audit_logs").insert({ action: "wallet_recharge_demo", performed_by: context.userId, organization_id: data.organizationId, metadata: { organizationId: data.organizationId, orderId: data.orderId, credits: pack.credits } } as any);
    return { ok: true };
  });
