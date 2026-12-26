import { describe, expect, it } from "vitest";
import { buildTrend, eventTrend, istDay, trendStart, trendTotals } from "./org-trend";

describe("dashboard trend", () => {
  it("uses Indian days: 19:00 UTC is already the next day", () => {
    expect(istDay("2026-12-01T18:29:00Z")).toBe("2026-12-01");
    expect(istDay("2026-12-01T18:30:00Z")).toBe("2026-12-02");
  });
  it("starts the window at Indian midnight", () => {
    expect(trendStart(new Date("2026-12-10T06:00:00Z").getTime(), 7)).toBe("2026-12-03T18:30:00.000Z");
  });
  it("keeps quiet days and ignores activity outside the window", () => {
    const p = buildTrend({ registeredAt: ["2026-12-01T05:00:00Z", "2026-12-03T05:00:00Z", "2026-11-01T05:00:00Z"], checkedInAt: ["2026-12-03T06:00:00Z"], payments: [{ at: "2026-12-02T05:00:00Z", amount: 250 }, { at: "2026-12-02T09:00:00Z", amount: 100 }] }, "2026-12-03", 3);
    expect(p).toEqual([{ day: "2026-12-01", registered: 1, attended: 0, collected: 0 }, { day: "2026-12-02", registered: 0, attended: 0, collected: 350 }, { day: "2026-12-03", registered: 1, attended: 1, collected: 0 }]);
    expect(trendTotals(p)).toEqual({ registered: 2, attended: 1, collected: 350 });
  });
  it("ends a finished event on its last activity and counts only received money", () => {
    const row = { registeredAt: "2026-06-01T05:00:00Z", checkedIn: true, checkedInAt: "2026-06-05T05:00:00Z", paymentStatus: "pending", paidAt: null, amountPaid: 0 };
    const p = eventTrend([row, { ...row, paymentStatus: "paid", paidAt: "2026-06-02T05:00:00Z", amountPaid: 500 }], new Date("2026-12-26T00:00:00Z").getTime());
    expect(p.at(-1)?.day).toBe("2026-06-05");
    expect(trendTotals(p)).toEqual({ registered: 2, attended: 2, collected: 500 });
  });
});
