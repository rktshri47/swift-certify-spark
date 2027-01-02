import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { feeOrderNotes, onlinePaidFields } from "./convenience-fee";

// Public, no-login fee payment by Registration ID. Amount always comes from the database, never the browser.
const regId = z.string().trim().min(8).max(24).transform((s) => s.toUpperCase());
const SEL = "id,pending_order_id,certificate_id,name_english,email,mobile_number,payment_status,fee_due_inr,fee_category,amount_paid_inr,convenience_fee_inr,payment_mode,event_id,events!inner(title,is_published,is_paid,registration_fee_inr,fee_tiers,early_bird_until,event_page_content,organization_id,online_fee_on_top,event_payout_settings(gateway_fee_percent,platform_fee_percent),organizations!inner(name))";
type Tier = { name: string; fee: number; earlyFee: number | null };

async function load(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("participants").select(SEL).eq("certificate_id", id).eq("events.is_published", true).maybeSingle();
  return { admin: supabaseAdmin, p: data as any };
}
function tiersOf(e: any): Tier[] { return Array.isArray(e?.fee_tiers) ? e.fee_tiers : []; }
async function amountFor(e: any, category: string | null) {
  const { feeFor } = await import("./event-fees");
  return feeFor({ flatFee: Number(e.registration_fee_inr ?? 0), tiers: tiersOf(e), earlyBirdUntil: e.early_bird_until, flatEarlyFee: (e.event_page_content ?? {}).early_fee_inr ?? null, category }).amount;
}

export const getPayInfo = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ registrationId: regId }).parse(i))
  .handler(async ({ data }) => {
    let { admin, p } = await load(data.registrationId);
    if (!p) return null;
    if (p.payment_status === "pending" && p.pending_order_id) {
      try { const { settleFeeOrder } = await import("./fee-settle.server"); if ((await settleFeeOrder(p.pending_order_id)) === "paid") p = (await load(data.registrationId)).p; } catch (e) { console.error("auto-settle", e); }
    }
    const tiers = tiersOf(p.events);
    const first = String(p.name_english ?? "").trim();
    const due = Number(p.fee_due_inr ?? 0);
    const { splitForEvent } = await import("./online-fee.server");
    const split = await splitForEvent(admin, p.events, p.payment_status === "pending" ? due : 0);
    return {
      registrationId: p.certificate_id as string, name: first, eventTitle: p.events.title as string, organizationName: p.events.organizations.name as string,
      status: (p.payment_status ?? "not_required") as string, due, convenienceFee: split.convenienceFee, total: split.total,
      paid: Number(p.amount_paid_inr ?? 0) + Number(p.convenience_fee_inr ?? 0),
      category: (p.fee_category ?? null) as string | null, tiers: tiers.map((t) => ({ name: t.name, fee: t.fee })),
    };
  });

export const setPayCategory = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ registrationId: regId, category: z.string().trim().min(1).max(80) }).parse(i))
  .handler(async ({ data }) => {
    const { admin, p } = await load(data.registrationId);
    if (!p || p.payment_status !== "pending") return { ok: false as const, message: "This fee is already settled." };
    if (!tiersOf(p.events).some((t) => t.name === data.category)) return { ok: false as const, message: "Please choose a valid category." };
    const amount = await amountFor(p.events, data.category);
    const upd = await admin.from("participants").update({ fee_category: data.category, fee_due_inr: amount, payment_status: amount > 0 ? "pending" : "not_required" }).eq("id", p.id).eq("payment_status", "pending");
    if (upd.error) return { ok: false as const, message: "Could not save. Please try again." };
    return { ok: true as const, amount };
  });

export const startPublicFeePayment = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ registrationId: regId }).parse(i))
  .handler(async ({ data }) => {
    const { admin, p } = await load(data.registrationId);
    if (!p) return { ok: false as const, message: "Registration not found." };
    if (p.payment_status !== "pending") return { ok: false as const, message: "This fee is already settled." };
    if (tiersOf(p.events).length && !p.fee_category) return { ok: false as const, message: "Please choose your category first." };
    const amount = Number(p.fee_due_inr ?? 0);
    if (amount <= 0) return { ok: false as const, message: "No fee is due." };
    const { razorpayKeys, createRazorpayOrder } = await import("./razorpay.server");
    if (!razorpayKeys()) return { ok: false as const, message: "Online payment is not set up yet. Please contact the organizer." };
    try {
      const { splitForEvent } = await import("./online-fee.server");
      const split = await splitForEvent(admin, p.events, amount);
      const o = await createRazorpayOrder(split.total, `fee_${String(p.id).slice(0, 8)}_${Date.now()}`, feeOrderNotes(p.id, split, p.events.online_fee_on_top));
      await admin.from("participants").update({ pending_order_id: o.orderId }).eq("id", p.id).eq("payment_status", "pending");
      return { ok: true as const, ...o, description: `Fee — ${p.events.title}`.slice(0, 250), prefill: { name: p.name_english ?? "", email: p.email ?? "", contact: p.mobile_number ?? "" } };
    } catch (e) { return { ok: false as const, message: e instanceof Error ? e.message : "Could not start payment." }; }
  });

export const confirmPublicFeePayment = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ registrationId: regId, orderId: z.string().min(5).max(60), paymentId: z.string().min(5).max(60), signature: z.string().min(10).max(200) }).parse(i))
  .handler(async ({ data }) => {
    const { verifyRazorpayPayment } = await import("./razorpay.server");
    let v; try { v = await verifyRazorpayPayment(data); } catch (e) { return { ok: false as const, message: e instanceof Error ? e.message : "Payment could not be verified." }; }
    const { admin, p } = await load(data.registrationId);
    if (!p || v.notes["kind"] !== "fee" || v.notes["participantId"] !== p.id) return { ok: false as const, message: "Payment could not be verified." };
    if (p.payment_status === "paid") return { ok: true as const, amount: v.amountInr, reference: data.paymentId };
    const upd = await admin.from("participants").update(onlinePaidFields(v, data.paymentId)).eq("id", p.id).eq("payment_status", "pending");
    if (upd.error) return { ok: false as const, message: "Payment received but could not be recorded. Please show this payment id to the organizer: " + data.paymentId };
    await admin.from("audit_logs").insert({ action: "fee_paid_online_link", event_id: p.event_id, organization_id: p.events.organization_id, performed_by: null, metadata: { participantId: p.id, amount: v.amountInr, orderId: data.orderId, paymentId: data.paymentId } } as any);
    return { ok: true as const, amount: v.amountInr, reference: data.paymentId };
  });
