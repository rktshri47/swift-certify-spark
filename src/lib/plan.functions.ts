import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// pay_per_event = one Standard Event Pass, conference_pro_pass = one Conference Pro Pass, event_upgrade = one Standard event raised to Conference Pro.
const PaidPlan = z.enum(["pay_per_event", "conference_pro_pass", "institutional_pro", "event_upgrade"]);
type Plan = z.infer<typeof PaidPlan>;
const PLAN_LABEL: Record<Plan, string> = { pay_per_event: "Standard Event Pass", conference_pro_pass: "Conference Pro Pass", institutional_pro: "Institution Pro", event_upgrade: "Conference Pro upgrade" };

async function authorize(context: { supabase: any; userId: string }, organizationId: string) {
  const { data: roles } = await context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId);
  const ok = (roles ?? []).some((r: any) => r.role === "platform_admin" || ((r.role === "org_admin" || r.role === "event_manager") && r.organization_id === organizationId));
  if (!ok) throw new Error("Only the organization admin or an event coordinator can buy a plan.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: s } = await supabaseAdmin.from("platform_settings").select("price_pay_per_event_inr,price_conference_pro_inr,price_institutional_pro_inr").eq("id", "global_config").single();
  const { upgradePriceInr } = await import("./event-level");
  const prices: Record<Plan, number | null> = { pay_per_event: s?.price_pay_per_event_inr ?? null, conference_pro_pass: s?.price_conference_pro_inr ?? null, institutional_pro: s?.price_institutional_pro_inr ?? null,
    event_upgrade: upgradePriceInr(s?.price_pay_per_event_inr, s?.price_conference_pro_inr) };
  return { supabaseAdmin, prices };
}

/** The Standard event this organization may raise to Conference Pro, or a message saying why not. */
async function upgradeTarget(db: any, orgId: string, eventId: string | null | undefined) {
  if (!eventId) return { message: "Please choose the event to upgrade." };
  const { data: ev } = await db.from("events").select("id,title,organization_id,certificate_only,event_level").eq("id", eventId).maybeSingle();
  if (!ev || ev.organization_id !== orgId || ev.certificate_only) return { message: "Event not found." };
  if (ev.event_level === "conference_pro") return { message: "This event is already Conference Pro." };
  return { event: ev as { id: string; title: string } };
}

/** A pass adds one unused pass of its kind (keeps a higher plan); the upgrade raises one event; Institutional Pro switches the plan for one year, or adds a year when it is already running. */
async function applyPlan(db: any, orgId: string, plan: Plan, eventId?: string | null) {
  if (plan === "event_upgrade") {
    if (!eventId) return "no event";
    const { error } = await db.from("events").update({ event_level: "conference_pro" }).eq("id", eventId).eq("organization_id", orgId).eq("certificate_only", false);
    return error;
  }
  const { settleExpiredPlans } = await import("./plan.server");
  await settleExpiredPlans(db, orgId);
  const { data: o } = await db.from("organizations").select("tier,paid_event_passes,conference_passes,plan_started_at,plan_expires_at").eq("id", orgId).single();
  if (!o) return "not found";
  const { renewedExpiry } = await import("./plan-validity");
  const now = new Date();
  // Paying again while the same yearly plan is running is a renewal: the new year starts where the running one ends.
  const running = o.tier === plan && !!o.plan_expires_at && new Date(o.plan_expires_at).getTime() > now.getTime();
  const onPasses = o.tier === "free_community" ? { tier: "pay_per_event" } : {};
  const update = plan === "pay_per_event" ? { paid_event_passes: (o.paid_event_passes ?? 0) + 1, ...onPasses }
    : plan === "conference_pro_pass" ? { conference_passes: (o.conference_passes ?? 0) + 1, ...onPasses }
    : { tier: plan, plan_started_at: running ? o.plan_started_at ?? now.toISOString() : now.toISOString(), plan_expires_at: renewedExpiry(running ? o.plan_expires_at : null, now).toISOString(), lapsed_tier: null };
  const { error } = await db.from("organizations").update(update).eq("id", orgId);
  return error;
}

export const startPlanCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), plan: PaidPlan, eventId: z.string().uuid().nullable().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const { prices, supabaseAdmin } = await authorize(context, data.organizationId);
    const amountInr = prices[data.plan];
    if (amountInr == null || amountInr <= 0) throw new Error("Price not set.");
    if (data.plan === "event_upgrade") { const t = await upgradeTarget(supabaseAdmin, data.organizationId, data.eventId); if (!t.event) throw new Error(t.message); }
    const { razorpayKeys, createRazorpayOrder } = await import("./razorpay.server");
    if (razorpayKeys()) {
      const o = await createRazorpayOrder(amountInr, `plan_${data.organizationId.slice(0, 8)}_${Date.now()}`, { kind: "plan", organizationId: data.organizationId, plan: data.plan, eventId: data.plan === "event_upgrade" ? data.eventId ?? "" : "" });
      return { ...o, amountInr, demo: false };
    }
    return { orderId: `demo_plan_${crypto.randomUUID().slice(0, 12)}`, amountInr, demo: true, keyId: "", amountPaise: 0 };
  });

export const confirmLivePlanPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ orderId: z.string().min(5).max(60), paymentId: z.string().min(5).max(60), signature: z.string().min(10).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    const { verifyRazorpayPayment } = await import("./razorpay.server");
    const v = await verifyRazorpayPayment(data);
    const orgId = v.notes["organizationId"]; const plan = PaidPlan.safeParse(v.notes["plan"]);
    if (v.notes["kind"] !== "plan" || !orgId || !plan.success) throw new Error("Payment could not be verified.");
    const { supabaseAdmin } = await authorize(context, orgId);
    const dup = await supabaseAdmin.from("wallet_transactions").select("id").eq("provider_reference", data.orderId).maybeSingle();
    if (dup.data) return { ok: true };
    const label = PLAN_LABEL[plan.data]; const eventId = v.notes["eventId"] || null;
    const ins = await supabaseAdmin.from("wallet_transactions").insert({ organization_id: orgId, credits: 0, amount_minor: Math.round(v.amountInr * 100),
      currency: "INR", transaction_type: "recharge", payment_provider: "razorpay", provider_reference: data.orderId, description: `Plan upgrade: ${label} (payment ${data.paymentId})`  }).select("id").single();
    if (ins.error) return { ok: true };
    const error = await applyPlan(supabaseAdmin, orgId, plan.data, eventId);
    if (error) throw new Error("Payment received but plan could not be activated. Please contact support.");
    await supabaseAdmin.from("audit_logs").insert({ action: "plan_upgrade", performed_by: context.userId, organization_id: orgId, event_id: plan.data === "event_upgrade" ? eventId : null, metadata: { plan: plan.data, orderId: data.orderId, paymentId: data.paymentId, amountInr: v.amountInr } } as any);
    const { emailInvoice } = await import("./invoice.server");
    await emailInvoice(supabaseAdmin, ins.data.id, new URL(getRequest().url).origin);
    return { ok: true };
  });

export const confirmDemoPlanPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), plan: PaidPlan, eventId: z.string().uuid().nullable().optional(), orderId: z.string().regex(/^demo_plan_[a-f0-9-]{12}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    if (process.env["RAZORPAY_KEY_SECRET"]) throw new Error("Demo payments are disabled.");
    const { supabaseAdmin, prices } = await authorize(context, data.organizationId);
    const amountInr = prices[data.plan] ?? 0;
    const dup = await supabaseAdmin.from("wallet_transactions").select("id").eq("provider_reference", data.orderId).maybeSingle();
    if (dup.data) return { ok: true };
    const label = PLAN_LABEL[data.plan];
    if (data.plan === "event_upgrade") { const t = await upgradeTarget(supabaseAdmin, data.organizationId, data.eventId); if (!t.event) throw new Error(t.message); }
    await supabaseAdmin.from("wallet_transactions").insert({ organization_id: data.organizationId, credits: 0, amount_minor: amountInr * 100,
      currency: "INR", transaction_type: "recharge", payment_provider: "razorpay_demo", provider_reference: data.orderId, description: `Demo plan upgrade: ${label}` });
    const error = await applyPlan(supabaseAdmin, data.organizationId, data.plan, data.eventId);
    if (error) throw new Error("Plan could not be activated.");
    await supabaseAdmin.from("audit_logs").insert({ action: "plan_upgrade_demo", performed_by: context.userId, metadata: { organizationId: data.organizationId, plan: data.plan, orderId: data.orderId, amountInr } } as any);
    return { ok: true };
  });

/** A yearly or custom plan includes Conference Pro, so an older Standard event of that organization is raised at no charge. */
export const includeEventInPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: ev } = await admin.from("events").select("organization_id").eq("id", data.eventId).maybeSingle();
    if (!ev) return { ok: false as const, message: "Event not found." };
    const { supabaseAdmin } = await authorize(context, ev.organization_id);
    const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(supabaseAdmin, ev.organization_id);
    const { data: org } = await supabaseAdmin.from("organizations").select("tier").eq("id", ev.organization_id).maybeSingle();
    const { planIncludesConferencePro } = await import("./event-level");
    if (!planIncludesConferencePro(org?.tier)) return { ok: false as const, message: "Your plan does not include Conference Pro. Please upgrade this event." };
    const t = await upgradeTarget(supabaseAdmin, ev.organization_id, data.eventId);
    if (!t.event) return { ok: false as const, message: t.message };
    const error = await applyPlan(supabaseAdmin, ev.organization_id, "event_upgrade", data.eventId);
    if (error) return { ok: false as const, message: "Could not upgrade this event. Please try again." };
    await supabaseAdmin.from("audit_logs").insert({ action: "event_level_included", performed_by: context.userId, organization_id: ev.organization_id, event_id: data.eventId, metadata: { title: t.event.title, plan: org?.tier } } as any);
    return { ok: true as const };
  });
