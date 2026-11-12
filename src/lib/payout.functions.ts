import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedStaff } from "./staff-data.functions";
import { canRecordInstallment, payoutSummary } from "./payout-ledger";

async function scope(context: any) {
  const a = await requireVerifiedStaff(context);
  const platformAdmin = a.roles.some((r: any) => r.role === "platform_admin");
  const orgAdminOf = a.roles.filter((r: any) => r.role === "org_admin" && r.organization_id).map((r: any) => r.organization_id as string);
  const orgIds = a.roles.flatMap((r: any) => r.organization_id ? [r.organization_id as string] : []);
  return { ...a, platformAdmin, orgAdminOf, orgIds };
}
const mask = (n: string) => n.length <= 4 ? n : "•".repeat(Math.min(8, n.length - 4)) + n.slice(-4);

async function ledgerFor(db: any, eventId: string) {
  const [{ data: ev }, { data: ps }, { data: st }, { data: gl }, { data: entries }] = await Promise.all([
    db.from("events").select("id,title,organization_id,organizations(name)").eq("id", eventId).maybeSingle(),
    db.from("participants").select("amount_paid_inr").eq("event_id", eventId).eq("payment_status", "paid").eq("payment_mode", "online"),
    db.from("event_payout_settings").select("*").eq("event_id", eventId).maybeSingle(),
    db.from("platform_settings").select("default_gateway_fee_percent,default_platform_fee_percent").eq("id", "global_config").maybeSingle(),
    db.from("event_payouts").select("id,amount_inr,method,utr,paid_on,note,created_at").eq("event_id", eventId).order("paid_on").order("created_at"),
  ]);
  if (!ev) throw new Error("Event not found.");
  const onlineCollected = (ps ?? []).reduce((s: number, p: any) => s + Number(p.amount_paid_inr ?? 0), 0);
  const customFees = st?.gateway_fee_percent != null || st?.platform_fee_percent != null;
  const gatewayFeePercent = Number(st?.gateway_fee_percent ?? gl?.default_gateway_fee_percent ?? 2.36), platformFeePercent = Number(st?.platform_fee_percent ?? gl?.default_platform_fee_percent ?? 0);
  const list: { id: string; amount: number; method: string; utr: string; paidOn: string; note: string }[] = (entries ?? []).map((e: any) => ({ id: e.id, amount: Number(e.amount_inr), method: e.method, utr: e.utr, paidOn: e.paid_on, note: e.note ?? "" }));
  return { event: { id: ev.id, title: ev.title, organizationId: ev.organization_id, organizationName: ev.organizations?.name ?? "" },
    onlinePayments: (ps ?? []).length, customFees, gatewayFeePercent, platformFeePercent,
    requestedAt: st?.requested_at ?? null, requestNote: st?.request_note ?? "",
    summary: payoutSummary({ onlineCollected, gatewayFeePercent, platformFeePercent, entries: list }), entries: list };
}

export const getEventPayout = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scope(context);
    const l = await ledgerFor(s.supabaseAdmin, data.eventId);
    if (!s.platformAdmin && !s.orgIds.includes(l.event.organizationId)) throw new Error("Access is not permitted.");
    const { data: bank } = await s.supabaseAdmin.from("organization_payout_accounts").select("*").eq("organization_id", l.event.organizationId).maybeSingle();
    return { ...l, canEditBank: s.platformAdmin || s.orgAdminOf.includes(l.event.organizationId), isPlatformAdmin: s.platformAdmin,
      bank: bank ? { holder: bank.account_holder, account: s.platformAdmin ? bank.account_number : mask(bank.account_number), ifsc: bank.ifsc, bankName: bank.bank_name ?? "", upi: bank.upi_id ?? "" } : null };
  });

export const saveBankAccount = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), holder: z.string().trim().min(2).max(120), account: z.string().trim().regex(/^\d{6,20}$/, "Enter a valid account number."),
    ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter a valid IFSC."), bankName: z.string().trim().max(120).optional(), upi: z.string().trim().max(80).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scope(context);
    if (!s.platformAdmin && !s.orgAdminOf.includes(data.organizationId)) throw new Error("Only the organization admin can change bank details.");
    const { error } = await s.supabaseAdmin.from("organization_payout_accounts").upsert({ organization_id: data.organizationId, account_holder: data.holder, account_number: data.account, ifsc: data.ifsc,
      bank_name: data.bankName || null, upi_id: data.upi || null, updated_by: context.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error("Bank details could not be saved.");
    await s.supabaseAdmin.from("audit_logs").insert({ organization_id: data.organizationId, action: "payout_bank_updated", performed_by: context.userId, metadata: { ifsc: data.ifsc } } as any);
    return { ok: true };
  });

export const requestPayout = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), note: z.string().max(300).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scope(context);
    const l = await ledgerFor(s.supabaseAdmin, data.eventId);
    if (!s.platformAdmin && !s.orgAdminOf.includes(l.event.organizationId)) throw new Error("Only the organization admin can request a payout.");
    if (l.summary.balance <= 0) throw new Error("There is no balance to pay out.");
    const { data: bank } = await s.supabaseAdmin.from("organization_payout_accounts").select("organization_id").eq("organization_id", l.event.organizationId).maybeSingle();
    if (!bank) throw new Error("Add bank details first.");
    await s.supabaseAdmin.from("event_payout_settings").upsert({ event_id: data.eventId, requested_at: new Date().toISOString(), requested_by: context.userId, request_note: data.note || null, updated_at: new Date().toISOString() });
    await s.supabaseAdmin.from("audit_logs").insert({ organization_id: l.event.organizationId, event_id: data.eventId, action: "payout_requested", performed_by: context.userId, metadata: { balance: l.summary.balance } } as any);
    return { ok: true };
  });

async function requireAdmin(context: any) { const s = await scope(context); if (!s.platformAdmin) throw new Error("Platform administrator access is required."); return s; }

export const recordPayout = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), amount: z.number().positive().max(100000000), method: z.enum(["neft", "rtgs", "imps", "upi", "cheque"]),
    utr: z.string().trim().min(4).max(60), paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().max(200).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requireAdmin(context);
    const l = await ledgerFor(s.supabaseAdmin, data.eventId);
    if (!canRecordInstallment(data.amount, l.summary.balance)) throw new Error(`Amount is more than the balance due (₹${l.summary.balance}).`);
    const { error } = await s.supabaseAdmin.from("event_payouts").insert({ event_id: data.eventId, organization_id: l.event.organizationId, amount_inr: data.amount, method: data.method, utr: data.utr, paid_on: data.paidOn, note: data.note || null, recorded_by: context.userId });
    if (error) throw new Error("Payment could not be recorded.");
    await s.supabaseAdmin.from("audit_logs").insert({ organization_id: l.event.organizationId, event_id: data.eventId, action: "payout_recorded", performed_by: context.userId, metadata: { amount: data.amount, utr: data.utr } } as any);
    return { ok: true };
  });

export const setPayoutFees = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), gateway: z.number().min(0).max(10).nullable(), platform: z.number().min(0).max(30).nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requireAdmin(context);
    await s.supabaseAdmin.from("event_payout_settings").upsert({ event_id: data.eventId, gateway_fee_percent: data.gateway, platform_fee_percent: data.platform, updated_at: new Date().toISOString() });
    return { ok: true };
  });

export const listSettlements = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requireAdmin(context);
  const db = s.supabaseAdmin;
  const { data: ps } = await db.from("participants").select("event_id").eq("payment_status", "paid").eq("payment_mode", "online").limit(5000);
  const { data: paidEv } = await db.from("event_payouts").select("event_id").limit(5000);
  const ids = [...new Set([...(ps ?? []), ...(paidEv ?? [])].map((r: any) => r.event_id as string))].slice(0, 100);
  const rows = await Promise.all(ids.map((id) => ledgerFor(db, id)));
  return rows.map((r) => ({ eventId: r.event.id, title: r.event.title, org: r.event.organizationName, requestedAt: r.requestedAt, ...r.summary }))
    .sort((a, b) => (b.requestedAt ? 1 : 0) - (a.requestedAt ? 1 : 0) || b.balance - a.balance);
});
