/** Tax invoice rules for CerGeMA plan and wallet payments (prices are GST-inclusive). */
export const SELLER = {
  legalName: "MANGAL HANDS (OPC) PRIVATE LIMITED",
  gstin: "09AAUCM1653J1ZW",
  state: "Uttar Pradesh",
  stateCode: "09",
  sac: "9983",
  registeredOffice: "T2/603, Bhagirathi Enclave, Saheed Path, Awadh Vihar Yojna, Lucknow, Uttar Pradesh – 226002",
  incubation: "Anveshan Foundation Incubation Center, Indira Gandhi Delhi Technical University for Women (IGDTUW), Kashmere Gate, Delhi – 110006",
  website: "cergema.mangalhands.com",
  email: "cergema.support@gmail.com",
} as const;

export const GST_RATE = 18;

export const INDIAN_STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] as const;

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const isValidGstin = (g: string) => GSTIN_RE.test(g.trim().toUpperCase());

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Splits a GST-inclusive total. Same state as seller (or unknown) → CGST + SGST; other state → IGST.
 * Tax parts are rounded and the taxable value absorbs the paisa difference so parts always add to the total.
 */
export function gstBreakup(totalInr: number, buyerState?: string | null) {
  const total = r2(totalInr);
  const tax = r2(total - total / (1 + GST_RATE / 100));
  const interState = !!buyerState && buyerState !== SELLER.state;
  if (interState) return { total, taxable: r2(total - tax), igst: tax, cgst: 0, sgst: 0, interState };
  const half = Math.round(Math.round(tax * 100) / 2) / 100;
  return { total, taxable: r2(total - half * 2), igst: 0, cgst: half, sgst: half, interState };
}

/** Buyer billing details may be corrected until the end of the month after payment (before GST filing). */
export function billingEditableUntil(paidAt: Date) {
  const ist = new Date(paidAt.getTime() + 5.5 * 3600 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, 1) - 5.5 * 3600 * 1000);
}
export const canEditBilling = (paidAt: Date, now = new Date()) => now < billingEditableUntil(paidAt);

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function upTo999(n: number): string {
  const h = Math.floor(n / 100), rest = n % 100;
  const r = rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? " " + ONES[rest % 10] : ""}`;
  return [h ? `${ONES[h]} Hundred` : "", r ?? ""].filter(Boolean).join(" ");
}
function indianWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7), lakh = Math.floor((n % 1e7) / 1e5), thousand = Math.floor((n % 1e5) / 1000), rest = n % 1000;
  if (crore) parts.push(`${indianWords(crore)} Crore`);
  if (lakh) parts.push(`${upTo999(lakh)} Lakh`);
  if (thousand) parts.push(`${upTo999(thousand)} Thousand`);
  if (rest) parts.push(upTo999(rest));
  return parts.join(" ");
}
export function amountInWords(inr: number) {
  const rupees = Math.floor(r2(inr)), paise = Math.round((r2(inr) - rupees) * 100);
  return `Indian Rupees ${indianWords(rupees)}${paise ? ` and ${upTo999(paise)} Paise` : ""} Only`;
}
