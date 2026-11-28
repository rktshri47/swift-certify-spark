// Server-only: settles a participant fee from a Razorpay order by re-reading it from Razorpay (never trusts the caller).
import { razorpayKeys } from "./razorpay.server";

function auth(k: { keyId: string; secret: string }) { return "Basic " + btoa(`${k.keyId}:${k.secret}`); }

/** Returns "paid" when the order is paid and the participant was (or already is) marked paid, "unpaid" otherwise, "unknown" for non-fee orders. Throws on Razorpay/database failure. */
export async function settleFeeOrder(orderId: string): Promise<"paid" | "unpaid" | "unknown"> {
  const k = razorpayKeys(); if (!k) return "unknown";
  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: auth(k) } });
  if (res.status === 400 || res.status === 404) return "unknown";
  if (!res.ok) throw new Error(`Razorpay order read failed ${res.status}`);
  const o = (await res.json()) as { amount: number; amount_paid: number; status: string; notes?: Record<string, string> };
  if (o.notes?.["kind"] !== "fee" || !o.notes["participantId"]) return "unknown";
  if (o.status !== "paid" || o.amount_paid < o.amount) return "unpaid";
  const pr = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`, { headers: { Authorization: auth(k) } });
  const pays = pr.ok ? ((await pr.json()) as { items?: { id: string; status: string }[] }).items ?? [] : [];
  const paymentId = pays.find((x) => x.status === "captured")?.id ?? orderId;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const pid = o.notes["participantId"];
  const upd = await supabaseAdmin.from("participants")
    .update({ payment_status: "paid", amount_paid_inr: o.amount / 100, payment_reference: paymentId, payment_mode: "online", payment_received_at: new Date().toISOString(), pending_order_id: null })
    .eq("id", pid).eq("payment_status", "pending").select("id,event_id,events(organization_id)");
  if (upd.error) throw new Error("Could not record payment");
  const row = upd.data?.[0] as any;
  if (row) await supabaseAdmin.from("audit_logs").insert({ action: "fee_paid_online_auto", event_id: row.event_id, organization_id: row.events?.organization_id ?? null, performed_by: null, metadata: { participantId: pid, amount: o.amount / 100, orderId, paymentId } } as any);
  return "paid";
}
