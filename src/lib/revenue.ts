// Pure platform revenue maths shared by the SuperAdmin Revenue page and its server function.
// Prices are GST-inclusive, so GST is taken out of every payment (total × 18/118).
export type RevenueKind = "plan" | "recharge" | "commission";
export type RevenueItem = { kind: RevenueKind; amountInr: number; at: string };
export type MonthRow = { key: string; label: string; plan: number; recharge: number; commission: number; gross: number; gst: number; gatewayFee: number; net: number; payments: number };

const r2 = (n: number) => Math.round(n * 100) / 100;
export const GST_RATE = 0.18;

/** IST calendar month key (YYYY-MM) of a timestamp. */
export function monthKeyIST(at: string) {
  const d = new Date(new Date(at).getTime() + 5.5 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
export function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}
export const kindOf = (description: string | null) => /plan upgrade/i.test(description ?? "") ? "plan" as const : "recharge" as const;

/** GST sits inside plan and recharge prices; commission is our fee on organizer collections, also GST-inclusive. Gateway fee applies to money we collect directly. */
export function monthRow(key: string, items: RevenueItem[], gatewayFeePercent: number): MonthRow {
  const sum = (k: RevenueKind) => r2(items.filter((i) => i.kind === k).reduce((s, i) => s + i.amountInr, 0));
  const plan = sum("plan"), recharge = sum("recharge"), commission = sum("commission");
  const gross = r2(plan + recharge + commission);
  const gst = r2(gross - gross / (1 + GST_RATE));
  const gatewayFee = r2(((plan + recharge) * Math.max(0, gatewayFeePercent)) / 100);
  return { key, label: monthLabel(key), plan, recharge, commission, gross, gst, gatewayFee, net: r2(gross - gst - gatewayFee), payments: items.filter((i) => i.kind !== "commission").length };
}

/** Last `months` IST months, newest first, including empty months so gaps are visible. */
export function monthlyRevenue(items: RevenueItem[], gatewayFeePercent: number, now: Date, months = 12): MonthRow[] {
  const nowKey = monthKeyIST(now.toISOString());
  const [y, m] = nowKey.split("-").map(Number);
  const out: MonthRow[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    out.push(monthRow(key, items.filter((it) => monthKeyIST(it.at) === key), gatewayFeePercent));
  }
  return out;
}

/** Month-over-month growth in percent; null when last month had nothing to compare. */
export function growthPercent(current: number, previous: number) {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
