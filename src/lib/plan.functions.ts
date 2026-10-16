import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PaidPlan = z.enum(["pay_per_event", "institutional_pro"]);

async function authorize(context: { supabase: any; userId: string }, organizationId: string) {
  const { data: roles } = await context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId);
  const ok = (roles ?? []).some((r: any) => r.role === "platform_admin" || (r.role === "org_admin" && r.organization_id === organizationId));
  if (!ok) throw new Error("Only the workspace owner can change its plan.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: s } = await supabaseAdmin.from("platform_settings").select("price_pay_per_event_inr,price_institutional_pro_inr").eq("id", "global_config").single();
  return { supabaseAdmin, prices: { pay_per_event: s?.price_pay_per_event_inr ?? null, institutional_pro: s?.price_institutional_pro_inr ?? null } as Record<string, number | null> };
}

export const startPlanCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), plan: PaidPlan }).parse(i))
  .handler(async ({ data, context }) => {
    const { prices } = await authorize(context, data.organizationId);
    const amountInr = prices[data.plan];
    if (amountInr == null) throw new Error("Price not set.");
    return { orderId: `demo_plan_${crypto.randomUUID().slice(0, 12)}`, amountInr, demo: !process.env["RAZORPAY_KEY_SECRET"] };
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
    const { error } = await supabaseAdmin.from("organizations").update({ tier: data.plan }).eq("id", data.organizationId);
    if (error) throw new Error("Plan could not be activated.");
    await supabaseAdmin.from("audit_logs").insert({ action: "plan_upgrade_demo", performed_by: context.userId, metadata: { organizationId: data.organizationId, plan: data.plan, orderId: data.orderId, amountInr } } as any);
    return { ok: true };
  });
