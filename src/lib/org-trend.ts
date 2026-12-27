// Day-by-day activity for the dashboard charts. Days are Indian calendar days, with quiet days kept as zeros.
export type TrendEvents = { registeredAt: readonly string[]; checkedInAt: readonly string[]; payments: readonly { at: string; amount: number }[] };
export type TrendPoint = { day: string; registered: number; attended: number; collected: number };

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;
export const TREND_DAYS = 90;

export const istDay = (at: string | number) => new Date(new Date(at).getTime() + IST).toISOString().slice(0, 10);

/** The first moment of the window that ends today and is `days` long. */
export const trendStart = (now: number, days = TREND_DAYS) => new Date(new Date(`${istDay(now)}T00:00:00Z`).getTime() - IST - (days - 1) * DAY).toISOString();

export function buildTrend(e: TrendEvents, end: string, days = TREND_DAYS): TrendPoint[] {
  const last = new Date(`${end}T00:00:00Z`).getTime();
  const points = Array.from({ length: days }, (_, i): TrendPoint => ({ day: new Date(last - (days - 1 - i) * DAY).toISOString().slice(0, 10), registered: 0, attended: 0, collected: 0 }));
  const byDay = new Map(points.map((p) => [p.day, p]));
  for (const at of e.registeredAt) { const p = byDay.get(istDay(at)); if (p) p.registered += 1; }
  for (const at of e.checkedInAt) { const p = byDay.get(istDay(at)); if (p) p.attended += 1; }
  for (const { at, amount } of e.payments) { const p = byDay.get(istDay(at)); if (p) p.collected += amount; }
  return points;
}

/** For one event: the window ends on its last activity, so a finished event still shows its story. */
export function eventTrend(rows: readonly { registeredAt: string; checkedIn: boolean; checkedInAt: string | null; paymentStatus: string | null; paidAt: string | null; amountPaid: number }[], now = Date.now()): TrendPoint[] {
  const e = {
    registeredAt: rows.map((r) => r.registeredAt),
    checkedInAt: rows.flatMap((r) => (r.checkedIn && r.checkedInAt ? [r.checkedInAt] : [])),
    payments: rows.flatMap((r) => (r.paymentStatus === "paid" && r.paidAt ? [{ at: r.paidAt, amount: r.amountPaid }] : [])),
  };
  const lastDay = [...e.registeredAt, ...e.checkedInAt, ...e.payments.map((p) => p.at)].map(istDay).sort().at(-1);
  const today = istDay(now);
  return buildTrend(e, lastDay && lastDay < today ? lastDay : today);
}

export const trendTotals = (points: readonly TrendPoint[]) => points.reduce((t, p) => ({ registered: t.registered + p.registered, attended: t.attended + p.attended, collected: t.collected + p.collected }), { registered: 0, attended: 0, collected: 0 });
