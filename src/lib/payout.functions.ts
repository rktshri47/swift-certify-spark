import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedStaff } from "./staff-data.functions";
import { ratesFor } from "./convenience-fee";
import { canRecordInstallment, payoutSummary, pickEventAccount, bankStatusAfterEdit, canPayToAccount, MAX_BANK_ACCOUNTS, type BankStatus } from "./payout-ledger";

async function scope(context: any) {
  const a = await requireVerifiedStaff(context);
  const platformAdmin = a.roles.some((r: any) => r.role === "platform_admin");
  const orgAdminOf = a.roles.filter((r: any) => r.role === "org_admin" && r.organization_id).map((r: any) => r.organization_id as string);
  const orgIds = a.roles.flatMap((r: any) => r.organization_id ? [r.organization_id as string] : []);
  return { ...a, platformAdmin, orgAdminOf, orgIds };
}
const mask = (n: string) => n.length <= 4 ? n : "•".repeat(Math.min(8, n.length - 4)) + n.slice(-4);

async function ledgerFor(db: any, eventId: string) {
  const [{ data: ev }, totalsResult, { data: st }, { data: gl }, { data: entries }] = await Promise.all([
    db.from("events").select("id,title,organization_id,organizations(name)").eq("id", eventId).maybeSingle(),
    db.rpc("event_payment_totals", { _event_id: eventId }),
    db.from("event_payout_settings").select("*").eq("event_id", eventId).maybeSingle(),
    db.from("platform_settings").select("default_gateway_fee_percent,default_platform_fee_percent").eq("id", "global_config").maybeSingle(),
    db.from("event_payouts").select("id,amount_inr,method,utr,paid_on,note,created_at").eq("event_id", eventId).order("paid_on").order("created_at"),
  ]);
  if (!ev) throw new Error("Event not found.");
  if (totalsResult.error || !totalsResult.data?.[0]) throw new Error("Payment totals could not be loaded.");
  const totals = totalsResult.data[0];
  const onlineCollected = Number(totals.online_collected);
  const coveredFees = Number(totals.covered_fees);
  const convenienceCollected = Number(totals.convenience_collected);
  const customFees = st?.gateway_fee_percent != null || st?.platform_fee_percent != null;
  const { gateway: gatewayFeePercent, platform: platformFeePercent } = ratesFor(st, gl);
  const list: { id: string; amount: number; method: string; utr: string; paidOn: string; note: string }[] = (entries ?? []).map((e: any) => ({ id: e.id, amount: Number(e.amount_inr), method: e.method, utr: e.utr, paidOn: e.paid_on, note: e.note ?? "" }));
  return { event: { id: ev.id, title: ev.title, organizationId: ev.organization_id, organizationName: ev.organizations?.name ?? "" },
    onlinePayments: Number(totals.online_count), cancelledCollected: Number(totals.cancelled_collected), cancelledCount: Number(totals.cancelled_count), customFees, coveredCount: Number(totals.covered_count), convenienceCollected, gatewayFeePercent, platformFeePercent,
    requestedAt: st?.requested_at ?? null, payoutAccountId: (st?.payout_account_id ?? null) as string | null, requestNote: st?.request_note ?? "",
    summary: payoutSummary({ onlineCollected, coveredFees, gatewayFeePercent, platformFeePercent, entries: list }), entries: list };
}

async function requireAdmin(context: any) { const s = await scope(context); if (!s.platformAdmin) throw new Error("Platform administrator access is required."); return s; }

type BankRow = { id: string; label: string | null; account_holder: string; account_number: string; ifsc: string; bank_name: string | null; branch: string | null; upi_id: string | null; is_primary: boolean; status: string; review_note: string | null; verified_at: string | null };
const bankDto = (b: BankRow, full: boolean) => ({ id: b.id, label: b.label ?? "", holder: b.account_holder, account: full ? b.account_number : mask(b.account_number), last4: b.account_number.slice(-4), ifsc: b.ifsc,
  bankName: b.bank_name ?? "", branch: b.branch ?? "", upi: b.upi_id ?? "", isPrimary: b.is_primary, status: b.status as BankStatus, reviewNote: b.review_note ?? "", verifiedAt: b.verified_at });
async function orgBanks(db: any, orgId: string): Promise<BankRow[]> {
  const { data } = await db.from("organization_bank_accounts").select("*").eq("organization_id", orgId).is("archived_at", null).order("is_primary", { ascending: false }).order("created_at");
  return data ?? [];
}

export const getEventPayout = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scope(context);
    const l = await ledgerFor(s.supabaseAdmin, data.eventId);
    if (!s.platformAdmin && !s.orgIds.includes(l.event.organizationId)) throw new Error("Access is not permitted.");
    const banks = await orgBanks(s.supabaseAdmin, l.event.organizationId);
    const chosen = pickEventAccount(banks.map((b) => ({ id: b.id, isPrimary: b.is_primary })), l.payoutAccountId);
    const list = banks.map((b) => bankDto(b, s.platformAdmin));
    return { ...l, canEditBank: s.platformAdmin || s.orgAdminOf.includes(l.event.organizationId), isPlatformAdmin: s.platformAdmin,
      accounts: list, bank: list.find((b) => b.id === chosen) ?? null };
  });

const bankInput = z.object({ organizationId: z.string().uuid(), id: z.string().uuid().optional(), label: z.string().trim().max(60).optional(), holder: z.string().trim().min(2).max(120),
  account: z.string().trim().regex(/^\d{6,20}$/, "Enter a valid account number."), ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter a valid IFSC."),
  bankName: z.string().trim().max(120).optional(), branch: z.string().trim().max(160).optional(), upi: z.string().trim().max(80).optional(), eventId: z.string().uuid().optional() });

async function requireOrgAdmin(context: any, orgId: string) {
  const s = await scope(context);
  if (!s.platformAdmin && !s.orgAdminOf.includes(orgId)) throw new Error("Only the organization admin can change bank details.");
  return s;
}

export const saveBankAccount = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => bankInput.parse(i))
  .handler(async ({ data, context }) => {
    const s = await requireOrgAdmin(context, data.organizationId);
    const db = s.supabaseAdmin, now = new Date().toISOString();
    const existing = await orgBanks(db, data.organizationId);
    const fields = { label: data.label || null, account_holder: data.holder, account_number: data.account, ifsc: data.ifsc, bank_name: data.bankName || null, branch: data.branch || null, upi_id: data.upi || null, updated_at: now };
    let id = data.id;
    if (id) {
      const old = existing.find((b) => b.id === id);
      if (!old) throw new Error("Bank account not found.");
      const status = bankStatusAfterEdit({ status: old.status as BankStatus, holder: old.account_holder, account: old.account_number, ifsc: old.ifsc }, { holder: data.holder, account: data.account, ifsc: data.ifsc });
      const reset = status !== old.status;
      const { error } = await db.from("organization_bank_accounts").update({ ...fields, status, ...(reset ? { verified_at: null, verified_by: null, review_note: null } : {}) }).eq("id", id).eq("organization_id", data.organizationId);
      if (error) throw new Error("Bank details could not be saved.");
    } else {
      if (existing.length >= MAX_BANK_ACCOUNTS) throw new Error(`You can keep up to ${MAX_BANK_ACCOUNTS} bank accounts. Remove one first.`);
      const { data: row, error } = await db.from("organization_bank_accounts").insert({ ...fields, organization_id: data.organizationId, is_primary: existing.length === 0, status: "pending", created_by: context.userId }).select("id").single();
      if (error || !row) throw new Error("Bank details could not be saved.");
      id = row.id;
    }
    if (data.eventId) await db.from("event_payout_settings").upsert({ event_id: data.eventId, payout_account_id: id, updated_at: now });
    await db.from("audit_logs").insert({ organization_id: data.organizationId, event_id: data.eventId ?? null, action: data.id ? "payout_bank_updated" : "payout_bank_added", performed_by: context.userId, metadata: { ifsc: data.ifsc, last4: data.account.slice(-4) } } as any);
    return { ok: true, id };
  });

export const manageBankAccount = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), id: z.string().uuid(), action: z.enum(["remove", "make_primary"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requireOrgAdmin(context, data.organizationId);
    const db = s.supabaseAdmin, now = new Date().toISOString();
    const banks = await orgBanks(db, data.organizationId);
    const b = banks.find((x) => x.id === data.id);
    if (!b) throw new Error("Bank account not found.");
    if (data.action === "remove") {
      await db.from("organization_bank_accounts").update({ archived_at: now, is_primary: false, updated_at: now }).eq("id", b.id);
      await db.from("event_payout_settings").update({ payout_account_id: null }).eq("payout_account_id", b.id);
      const next = banks.find((x) => x.id !== b.id);
      if (b.is_primary && next) await db.from("organization_bank_accounts").update({ is_primary: true }).eq("id", next.id);
    } else {
      await db.from("organization_bank_accounts").update({ is_primary: false }).eq("organization_id", data.organizationId);
      await db.from("organization_bank_accounts").update({ is_primary: true, updated_at: now }).eq("id", b.id);
    }
    await db.from("audit_logs").insert({ organization_id: data.organizationId, action: data.action === "remove" ? "payout_bank_removed" : "payout_bank_primary", performed_by: context.userId, metadata: { last4: b.account_number.slice(-4) } } as any);
    return { ok: true };
  });

export const chooseEventBank = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), accountId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const s0 = await scope(context);
    const l = await ledgerFor(s0.supabaseAdmin, data.eventId);
    const s = await requireOrgAdmin(context, l.event.organizationId);
    const banks = await orgBanks(s.supabaseAdmin, l.event.organizationId);
    if (!banks.some((b) => b.id === data.accountId)) throw new Error("Bank account not found.");
    await s.supabaseAdmin.from("event_payout_settings").upsert({ event_id: data.eventId, payout_account_id: data.accountId, updated_at: new Date().toISOString() });
    return { ok: true };
  });

export const requestPayout = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), note: z.string().max(300).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scope(context);
    const l = await ledgerFor(s.supabaseAdmin, data.eventId);
    if (!s.platformAdmin && !s.orgAdminOf.includes(l.event.organizationId)) throw new Error("Only the organization admin can request a payout.");
    if (l.summary.balance <= 0) throw new Error("There is no balance to pay out.");
    const banks = await orgBanks(s.supabaseAdmin, l.event.organizationId);
    const chosen = banks.find((b) => b.id === pickEventAccount(banks.map((x) => ({ id: x.id, isPrimary: x.is_primary })), l.payoutAccountId));
    if (!chosen) throw new Error("Add bank details first.");
    if (!canPayToAccount(chosen.status as BankStatus)) throw new Error("This bank account is not verified yet. Payouts start after verification.");
    await s.supabaseAdmin.from("event_payout_settings").upsert({ event_id: data.eventId, payout_account_id: chosen.id, requested_at: new Date().toISOString(), requested_by: context.userId, request_note: data.note || null, updated_at: new Date().toISOString() });
    await s.supabaseAdmin.from("audit_logs").insert({ organization_id: l.event.organizationId, event_id: data.eventId, action: "payout_requested", performed_by: context.userId, metadata: { balance: l.summary.balance } } as any);
    return { ok: true };
  });

export const listBankReviews = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const s = await requireAdmin(context);
  const { data } = await s.supabaseAdmin.from("organization_bank_accounts").select("*, organizations(name)").is("archived_at", null).order("created_at", { ascending: false }).limit(200);
  return (data ?? []).map((b: any) => ({ ...bankDto(b, true), organizationId: b.organization_id, org: b.organizations?.name ?? "" }));
});

export const reviewBankAccount = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), status: z.enum(["verified", "rejected"]), note: z.string().trim().max(200).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requireAdmin(context);
    if (data.status === "rejected" && !data.note) throw new Error("Write the reason for rejection.");
    const { data: b, error } = await s.supabaseAdmin.from("organization_bank_accounts").update({ status: data.status, review_note: data.note || null, verified_by: context.userId, verified_at: data.status === "verified" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", data.id).select("organization_id,account_number").single();
    if (error || !b) throw new Error("Could not update the bank account.");
    await s.supabaseAdmin.from("audit_logs").insert({ organization_id: b.organization_id, action: data.status === "verified" ? "payout_bank_verified" : "payout_bank_rejected", performed_by: context.userId, metadata: { last4: b.account_number.slice(-4), note: data.note } } as any);
    return { ok: true };
  });


export const recordPayout = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), amount: z.number().positive().max(100000000), method: z.enum(["neft", "rtgs", "imps", "upi", "cheque"]),
    utr: z.string().trim().min(4).max(60), paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().max(200).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await requireAdmin(context);
    const l = await ledgerFor(s.supabaseAdmin, data.eventId);
    const banks = await orgBanks(s.supabaseAdmin, l.event.organizationId);
    const chosen = banks.find((b) => b.id === pickEventAccount(banks.map((x) => ({ id: x.id, isPrimary: x.is_primary })), l.payoutAccountId));
    if (!chosen || !canPayToAccount(chosen.status as BankStatus)) throw new Error("Verify the organizer's bank account before recording a payment.");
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
  const { data: cancelled } = await db.from("registration_refunds").select("event_id").eq("payment_mode", "online").limit(5000);
  const ids = [...new Set([...(ps ?? []), ...(paidEv ?? []), ...(cancelled ?? [])].map((r: any) => r.event_id as string))].slice(0, 100);
  const rows = await Promise.all(ids.map((id) => ledgerFor(db, id)));
  return rows.map((r) => ({ eventId: r.event.id, title: r.event.title, org: r.event.organizationName, requestedAt: r.requestedAt, ...r.summary }))
    .sort((a, b) => (b.requestedAt ? 1 : 0) - (a.requestedAt ? 1 : 0) || b.balance - a.balance);
});

/** Private cancelled-payment ledger; cancellation does not imply that a refund was sent. */
export const getEventRefunds = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), offset: z.number().int().min(0) }).parse(i))
  .handler(async ({ data, context }) => {
    const s = await scope(context);
    const { data: event, error: eventError } = await s.supabaseAdmin.from("events").select("organization_id").eq("id", data.eventId).maybeSingle();
    if (eventError || !event || (!s.platformAdmin && !s.orgIds.includes(event.organization_id))) throw new Error("Event access is not permitted.");
    const { data: rows, error, count } = await s.supabaseAdmin.from("registration_refunds")
      .select("participant_id,registration_id,name,email,mobile,amount_paid_inr,convenience_fee_inr,payment_mode,payment_reference,paid_at,cancelled_at", { count: "exact" })
      .eq("event_id", data.eventId).order("cancelled_at", { ascending: false }).order("participant_id")
      .range(data.offset, data.offset + 24);
    if (error) throw new Error("Refund due records could not be loaded.");
    return { rows: rows ?? [], total: count ?? 0, nextOffset: data.offset + (rows?.length ?? 0) < (count ?? 0) && rows?.length ? data.offset + rows.length : null };
  });
