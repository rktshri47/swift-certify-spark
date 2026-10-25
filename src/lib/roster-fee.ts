export type ImportPaymentStatus = "pending" | "paid" | "exempt";

/** Read a spreadsheet "Payment Status" cell. Empty/unknown → null (no fee info). */
export function parsePaymentStatus(raw: string): ImportPaymentStatus | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (/^(paid|done|yes|y|received|complete|completed|success)$/.test(v)) return "paid";
  if (/^(exempt|free|complimentary|waived|nil|na|n\/a)$/.test(v)) return "exempt";
  if (/^(pending|unpaid|no|n|due|not paid)$/.test(v)) return "pending";
  return null;
}
