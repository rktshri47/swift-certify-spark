export type ImportPaymentStatus = "pending" | "paid" | "exempt";

export type FeeBadge = { tone: "paid" | "waived" | "pending"; label: string };

const MODE_LABEL: Record<string, string> = {
  online: "Online",
  cash: "Cash",
  upi: "UPI",
  offline: "Offline",
};

/**
 * The fee chip shown next to a roster name.
 * paid -> "₹250 Paid (Online)"; exempt -> "Fee waived"; pending -> the locked warning;
 * no fee (free event / not_required) -> no chip at all.
 */
export function feeBadge(p: {
  paymentStatus: string | null | undefined;
  paymentMode?: string | null;
  amountPaid?: number | null;
  feeDue?: number | null;
}): FeeBadge | null {
  if (p.paymentStatus === "pending") return { tone: "pending", label: "Fee pending · certificate locked" };
  if (p.paymentStatus === "exempt") return { tone: "waived", label: "Fee waived" };
  if (p.paymentStatus === "paid") {
    const amount = Number(p.amountPaid ?? 0) || Number(p.feeDue ?? 0);
    const mode = p.paymentMode ? MODE_LABEL[p.paymentMode.toLowerCase()] : undefined;
    const suffix = mode ? ` (${mode})` : "";
    return { tone: "paid", label: amount > 0 ? `₹${amount.toLocaleString("en-IN")} Paid${suffix}` : `Paid${suffix}` };
  }
  return null;
}

/** Read a spreadsheet "Payment Status" cell. Empty/unknown → null (no fee info). */
export function parsePaymentStatus(raw: string): ImportPaymentStatus | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (/^(paid|done|yes|y|received|complete|completed|success)$/.test(v)) return "paid";
  if (/^(exempt|free|complimentary|waived|nil|na|n\/a)$/.test(v)) return "exempt";
  if (/^(pending|unpaid|no|n|due|not paid)$/.test(v)) return "pending";
  return null;
}

export type FeeFilter = "all" | "paid" | "pending" | "exempt";
export const FEE_FILTERS: FeeFilter[] = ["all", "paid", "pending", "exempt"];

/** Same buckets as the Accounts totals, so a card count always equals the filtered list. */
export function matchesFeeFilter(p: { paymentStatus: string | null | undefined; feeDue?: number | string | null }, f: FeeFilter): boolean {
  if (f === "all") return true;
  if (f === "pending") return p.paymentStatus === "pending" && Number(p.feeDue ?? 0) > 0;
  return p.paymentStatus === f;
}
