import { escapeHtml, sendEmail } from "./mail.server";
import { SELLER } from "./invoice";

export function invoiceItem(description: string | null) {
  const d = description ?? "";
  const credits = d.match(/(\d[\d,]*) credits/)?.[1];
  if (/^Plan upgrade: Pay per event/i.test(d)) return "CerGeMA Event Pass (Pay per event plan)";
  if (/^Plan upgrade: Standard Event Pass/i.test(d)) return "CerGeMA Standard Event Pass (1 event)";
  if (/^Plan upgrade: Conference Pro Pass/i.test(d)) return "CerGeMA Conference Pro Pass (1 event)";
  if (/^Plan upgrade: Conference Pro upgrade/i.test(d)) return "CerGeMA Conference Pro upgrade (1 event)";
  if (/^Plan upgrade: Institution Pro/i.test(d)) return "CerGeMA Institution Pro plan";
  if (credits) return `CerGeMA Wallet Credits — ${credits} credits`;
  return "CerGeMA software service";
}
export const paymentIdOf = (description: string | null) => description?.match(/payment (pay_[A-Za-z0-9]+)/)?.[1] ?? null;

/** Emails the buyer a link to their invoice. Never throws: payment success must not depend on email. */
export async function emailInvoice(db: any, transactionId: string, origin: string) {
  try {
    const { data: t } = await db.from("wallet_transactions").select("id,invoice_number,amount_minor,description,invoice_buyer").eq("id", transactionId).maybeSingle();
    const to = t?.invoice_buyer?.email;
    if (!t?.invoice_number || !to) return false;
    const link = `${origin}/admin/invoice/${t.id}`;
    const amount = (Number(t.amount_minor) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });
    return await sendEmail(to, `Payment receipt & tax invoice ${t.invoice_number} — CerGeMA`,
      `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Thank you for your payment</h1><p>Dear ${escapeHtml(t.invoice_buyer?.name ?? "Customer")},</p><p>We have received <b>₹${amount}</b> for <b>${escapeHtml(invoiceItem(t.description))}</b>.</p><p>Invoice number: <b style="font-family:monospace">${escapeHtml(t.invoice_number)}</b></p><p><a href="${link}" style="display:inline-block;background:#17674f;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">View &amp; download invoice</a></p><p style="color:#555;font-size:13px">You can add your organization's GSTIN and address on the invoice page before the end of this month. The invoice is always available under Wallet → History.</p><p style="color:#555;font-size:12px">${SELLER.legalName} · GSTIN ${SELLER.gstin}</p></div>`);
  } catch (e) { console.error("Invoice email failed", e); return false; }
}
