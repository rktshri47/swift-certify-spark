import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedStaff } from "./staff-data.functions";
import { billType, canManageMoney, categoriesFor, creditUse, MAX_BILL_BYTES, MONEY_MODES, rupeesPerCredit, type MoneyEntry, type MoneyKind } from "./event-finance";
import { payoutSummary } from "./payout-ledger";

const BUCKET = "certificate-assets";
const eventInput = z.object({ eventId: z.string().uuid() });
const entryInput = eventInput.extend({ id: z.string().uuid() });

async function moneyScope(context: Parameters<typeof requireVerifiedStaff>[0], eventId: string) {
  const { roles, supabaseAdmin: db } = await requireVerifiedStaff(context);
  const { data: event } = await db.from("events").select("id,title,slug,start_date,end_date,venue_name,certificate_only,organization_id,organizations(name)").eq("id", eventId).maybeSingle();
  if (!event || !canManageMoney(roles, event.organization_id)) throw new Error("Event access is not permitted.");
  return { db, event };
}

/** Reads every row: one request returns at most 1,000, and an account must never be short. */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error || !data) throw new Error("The event's accounts could not be loaded.");
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

export const getEventFinance = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => eventInput.parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await moneyScope(context, data.eventId);
    const [paid, rows, used, recharges, own, global] = await Promise.all([
      allRows((a, b) => db.from("participants").select("amount_paid_inr,payment_mode").eq("event_id", event.id).eq("payment_status", "paid").order("id").range(a, b)),
      allRows((a, b) => db.from("event_money_entries").select("*").eq("event_id", event.id).order("entry_date", { ascending: false }).order("id").range(a, b)),
      allRows((a, b) => db.from("wallet_transactions").select("credits,description,provider_reference").eq("event_id", event.id).order("id").range(a, b)),
      allRows((a, b) => db.from("wallet_transactions").select("credits,amount_minor").eq("organization_id", event.organization_id).eq("transaction_type", "recharge").eq("payment_provider", "razorpay").like("description", "Recharge:%").order("id").range(a, b)),
      db.from("event_payout_settings").select("gateway_fee_percent,platform_fee_percent").eq("event_id", event.id).maybeSingle(),
      db.from("platform_settings").select("default_gateway_fee_percent,default_platform_fee_percent").eq("id", "global_config").maybeSingle(),
    ]);
    if (own.error || global.error) throw new Error("The event's accounts could not be loaded.");
    const sum = (online: boolean) => paid.filter((p) => (p.payment_mode === "online") === online).reduce((s, p) => s + Number(p.amount_paid_inr ?? 0), 0);
    const feesOnline = sum(true);
    // Same charges as the payout card, so both always agree.
    const p = payoutSummary({ onlineCollected: feesOnline, entries: [], gatewayFeePercent: Number(own.data?.gateway_fee_percent ?? global.data?.default_gateway_fee_percent ?? 2.36),
      platformFeePercent: Number(own.data?.platform_fee_percent ?? global.data?.default_platform_fee_percent ?? 0) });
    const entries: MoneyEntry[] = rows.map((r) => ({ id: r.id, kind: r.kind as MoneyKind, category: r.category, title: r.title, amount: Number(r.amount_inr), date: r.entry_date,
      party: r.party ?? "", handledBy: r.handled_by ?? "", mode: r.payment_mode, hasBill: Boolean(r.bill_ref) }));
    const credits = creditUse(used.map((u) => ({ credits: u.credits, description: u.description, reference: u.provider_reference })));
    const rate = rupeesPerCredit(recharges.map((r) => ({ credits: r.credits, amountInr: Number(r.amount_minor ?? 0) / 100 })));
    return {
      event: { id: event.id, title: event.title, slug: event.slug, startDate: event.start_date, endDate: event.end_date, venue: event.venue_name ?? "", organizationName: event.organizations?.name ?? "Organization" },
      feesOnline, feesOffline: sum(false), paymentCharges: p.gatewayFee + p.platformFee, entries,
      credits: { ...credits, approxInr: rate == null ? null : Math.round(credits.credits * rate) },
    };
  });

const text = (max: number) => z.string().trim().max(max).default("");
const saveInput = eventInput.extend({
  id: z.string().uuid().optional(), kind: z.enum(["income", "expense"]), category: z.string().max(40),
  title: z.string().trim().min(1, "Write what it was for.").max(160), amount: z.number().positive("Enter an amount above zero.").max(99_999_999).multipleOf(0.01),
  date: z.string().date(), party: text(120), handledBy: text(120), mode: z.enum(Object.keys(MONEY_MODES) as [keyof typeof MONEY_MODES]),
  billBase64: z.string().max(4_200_000).optional(), removeBill: z.boolean().default(false),
}).refine((d) => Object.hasOwn(categoriesFor(d.kind), d.category), "Choose a category.");

export const saveMoneyEntry = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => saveInput.parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await moneyScope(context, data.eventId);
    const old = data.id ? (await db.from("event_money_entries").select("bill_ref").eq("id", data.id).eq("event_id", event.id).maybeSingle()).data : null;
    if (data.id && !old) return { ok: false as const, message: "This entry was already removed." };
    let newBill: string | null = null;
    if (data.billBase64) {
      const bytes = Buffer.from(data.billBase64, "base64"); const type = billType(bytes);
      if (!type) return { ok: false as const, message: "Attach the bill as a photo or PDF." };
      if (bytes.length > MAX_BILL_BYTES) return { ok: false as const, message: "Bills must be under 3 MB." };
      newBill = `finance/${event.id}/bill-${crypto.randomUUID()}.${type.split("/")[1]}`;
      if ((await db.storage.from(BUCKET).upload(newBill, bytes, { contentType: type })).error) return { ok: false as const, message: "The bill could not be uploaded. Nothing was saved." };
    }
    const row = { kind: data.kind, category: data.category, title: data.title, amount_inr: data.amount, entry_date: data.date, party: data.party || null, handled_by: data.handledBy || null, payment_mode: data.mode,
      ...(newBill ? { bill_ref: newBill } : data.removeBill ? { bill_ref: null } : {}) };
    const res = data.id ? await db.from("event_money_entries").update(row).eq("id", data.id).eq("event_id", event.id).select("id").single()
      : await db.from("event_money_entries").insert({ ...row, event_id: event.id, created_by: context.userId }).select("id").single();
    if (res.error) {
      if (newBill) await db.storage.from(BUCKET).remove([newBill]);
      return { ok: false as const, message: "This entry could not be saved. Please try again." };
    }
    if (old?.bill_ref && (newBill || data.removeBill)) await db.storage.from(BUCKET).remove([old.bill_ref]);
    await db.from("audit_logs").insert({ organization_id: event.organization_id, event_id: event.id, action: data.id ? "event_money_updated" : "event_money_added", performed_by: context.userId, metadata: { entryId: res.data.id, kind: data.kind, category: data.category, amount: data.amount } });
    return { ok: true as const };
  });

export const deleteMoneyEntry = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => entryInput.parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await moneyScope(context, data.eventId);
    const { data: gone, error } = await db.from("event_money_entries").delete().eq("id", data.id).eq("event_id", event.id).select("kind,category,title,amount_inr,bill_ref").maybeSingle();
    if (error) return { ok: false as const, message: "This entry could not be deleted." };
    if (!gone) return { ok: true as const };
    if (gone.bill_ref) await db.storage.from(BUCKET).remove([gone.bill_ref]);
    await db.from("audit_logs").insert({ organization_id: event.organization_id, event_id: event.id, action: "event_money_deleted", performed_by: context.userId, metadata: { kind: gone.kind, category: gone.category, title: gone.title, amount: Number(gone.amount_inr) } });
    return { ok: true as const };
  });

/** A bill is private: the link is made on request and stops working after ten minutes. */
export const openBill = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => entryInput.parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await moneyScope(context, data.eventId);
    const { data: row } = await db.from("event_money_entries").select("bill_ref").eq("id", data.id).eq("event_id", event.id).maybeSingle();
    const signed = row?.bill_ref ? await db.storage.from(BUCKET).createSignedUrl(row.bill_ref, 600) : null;
    return signed?.data ? { ok: true as const, url: signed.data.signedUrl } : { ok: false as const, message: "The bill could not be opened." };
  });
