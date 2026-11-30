import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scopeFor } from "./wallet.functions";
import { billingEditableUntil, canEditBilling, gstBreakup, INDIAN_STATES, isValidGstin } from "./invoice";

type Buyer = { name: string; email: string | null; mobile: string | null; gstin: string | null; address: string | null; state: string | null };

async function load(context: { supabase: any; userId: string }, id: string) {
  const s = await scopeFor(context);
  const { data: t } = await (s.supabaseAdmin as any).from("wallet_transactions").select("id,organization_id,amount_minor,description,provider_reference,created_at,invoice_number,invoice_buyer").eq("id", id).maybeSingle() as { data: { id: string; organization_id: string; amount_minor: number | null; description: string | null; provider_reference: string | null; created_at: string; invoice_number: string | null; invoice_buyer: Buyer | null } | null };
  if (!t?.invoice_number || (!s.platformAdmin && !s.orgIds.includes(t.organization_id))) throw new Error("Invoice not found.");
  return { s, t };
}

export const getInvoice = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { t } = await load(context, data.id);
    const { invoiceItem, paymentIdOf } = await import("./invoice.server");
    const buyer = (t.invoice_buyer ?? {}) as Buyer;
    const paidAt = new Date(t.created_at);
    return { id: t.id, number: t.invoice_number as string, paidAt: t.created_at, item: invoiceItem(t.description), orderId: t.provider_reference, paymentId: paymentIdOf(t.description),
      buyer, breakup: gstBreakup(Number(t.amount_minor) / 100, buyer.state), editable: canEditBilling(paidAt), editableUntil: billingEditableUntil(paidAt).toISOString() };
  });

export const updateInvoiceBilling = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), gstin: z.string().trim().max(15), address: z.string().trim().max(300), state: z.enum(INDIAN_STATES).nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const { s, t } = await load(context, data.id);
    if (!canEditBilling(new Date(t.created_at))) return { ok: false, message: "This invoice is locked for GST filing and can no longer be changed." };
    const gstin = data.gstin.toUpperCase() || null;
    if (gstin && !isValidGstin(gstin)) return { ok: false, message: "Please check the GSTIN — it should be 15 characters, like 09AAUCM1653J1ZW." };
    const buyer = { ...(t.invoice_buyer ?? {}), gstin, address: data.address || null, state: data.state };
    const u = await (s.supabaseAdmin as any).from("wallet_transactions").update({ invoice_buyer: buyer } as any).eq("id", t.id);
    if (u.error) return { ok: false, message: "Could not save billing details." };
    await s.supabaseAdmin.from("organizations").update({ billing_gstin: gstin, billing_address: data.address || null, billing_state: data.state } as any).eq("id", t.organization_id);
    return { ok: true, message: "Billing details saved." };
  });
