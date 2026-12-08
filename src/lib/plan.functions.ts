import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PaidPlan = z.enum(["pay_per_event", "institutional_pro"]);

async function authorize(context: { supabase: any; userId: string }, organizationId: string) {
  const { data: roles } = await context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId);
  const ok = (roles ?? []).some((r: any) => r.role === "platform_admin" || ((r.role === "org_admin" || r.role === "event_manager") && r.organization_id === organizationId));
  if (!ok) throw new Error("Only the organization admin or an event coordinator can buy a plan.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: s } = await supabaseAdmin.from("platform_settings").select("price_pay_per_event_inr,price_institutional_pro_inr").eq("id", "global_config").single();
  return { supabaseAdmin, prices: { pay_per_event: s?.price_pay_per_event_inr ?? null, institutional_pro: s?.price_institutional_pro_inr ?? null } as Record<string, number | null> };
}

/** Pay-per-Event adds one Event Pass (keeps a higher plan); Institutional Pro switches the plan for one year, or adds a year when it is already running. */
async function applyPlan(db: any, orgId: string, plan: "pay_per_event" | "institutional_pro") {
  const { settleExpiredPlans } = await import("./plan.server");
  await settleExpiredPlans(db, orgId);
  const { data: o } = await db.from("organizations").select("tier,paid_event_passes,plan_started_at,plan_expires_at").eq("id", orgId).single();
  if (!o) return "not found";
  const { renewedExpiry } = await import("./plan-validity");
  const now = new Date();
  // Paying again while the same yearly plan is running is a renewal: the new year starts where the running one ends.
  const running = o.tier === plan && !!o.plan_expires_at && new Date(o.plan_expires_at).getTime() > now.getTime();
  const update = plan === "pay_per_event"
    ? { paid_event_passes: (o.paid_event_passes ?? 0) + 1, ...(o.tier === "free_community" ? { tier: "pay_per_event" } : {}) }
    : { tier: plan, plan_started_at: running ? o.plan_started_at ?? now.toISOString() : now.toISOString(), plan_expires_at: renewedExpiry(running ? o.plan_expires_at : null, now).toISOString(), lapsed_tier: null };
  const { error } = await db.from("organizations").update(update).eq("id", orgId);
  return error;
}

export const startPlanCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), plan: PaidPlan }).parse(i))
  .handler(async ({ data, context }) => {
    const { prices } = await authorize(context, data.organizationId);
    const amountInr = prices[data.plan];
    if (amountInr == null) throw new Error("Price not set.");
    const { razorpayKeys, createRazorpayOrder } = await import("./razorpay.server");
    if (razorpayKeys()) {
      const o = await createRazorpayOrder(amountInr, `plan_${data.organizationId.slice(0, 8)}_${Date.now()}`, { kind: "plan", organizationId: data.organizationId, plan: data.plan });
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
    const label = plan.data === "pay_per_event" ? "Pay per event" : "Institution Pro";
    const ins = await supabaseAdmin.from("wallet_transactions").insert({ organization_id: orgId, credits: 0, amount_minor: Math.round(v.amountInr * 100),
      currency: "INR", transaction_type: "recharge", payment_provider: "razorpay", provider_reference: data.orderId, description: `Plan upgrade: ${label} (payment ${data.paymentId})`  }).select("id").single();
    if (ins.error) return { ok: true };
    const error = await applyPlan(supabaseAdmin, orgId, plan.data);
    if (error) throw new Error("Payment received but plan could not be activated. Please contact support.");
    await supabaseAdmin.from("audit_logs").insert({ action: "plan_upgrade", performed_by: context.userId, organization_id: orgId, metadata: { plan: plan.data, orderId: data.orderId, paymentId: data.paymentId, amountInr: v.amountInr } } as any);
    const { emailInvoice } = await import("./invoice.server");
    await emailInvoice(supabaseAdmin, ins.data.id, new URL(getRequest().url).origin);
    return { ok: true };
  });

export const confirmDemoPlanPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), plan: PaidPlan, orderId: z.string().regex(/^demo_plan_[a-f0-9-]{12}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    if (process.env["RAZORPAY_KEY_SECRET"]) throw new Error("Demo payments are disabled.");
    const { supabaseAdmin, prices } = await authorize(context, data.organizationId);
    const amountInr = prices[data.plan] ?? 0;
    const dup = await supabaseAdmin.from("wallet_transactions").select("id").eq("provider_reference", data.orderId).maybeSingle();
    if (dup.data) return { ok: true };
    const label = data.plan === "pay_per_event" ? "Pay per event" : "Institution Pro";
    await supabaseAdmin.from("wallet_transactions").insert({ organization_id: data.organizationId, credits: 0, amount_minor: amountInr * 100,
      currency: "INR", transaction_type: "recharge", payment_provider: "razorpay_demo", provider_reference: data.orderId, description: `Demo plan upgrade: ${label}` });
    const error = await applyPlan(supabaseAdmin, data.organizationId, data.plan);
    if (error) throw new Error("Plan could not be activated.");
    await supabaseAdmin.from("audit_logs").insert({ action: "plan_upgrade_demo", performed_by: context.userId, metadata: { organizationId: data.organizationId, plan: data.plan, orderId: data.orderId, amountInr } } as any);
    return { ok: true };
  });
