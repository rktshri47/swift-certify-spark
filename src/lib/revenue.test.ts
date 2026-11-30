import { describe, expect, it } from "vitest";
import { growthPercent, kindOf, monthKeyIST, monthRow, monthlyRevenue } from "./revenue";

describe("platform revenue", () => {
  it("takes 18% GST out of a GST-inclusive ₹999 plan", () => {
    const r = monthRow("2026-11", [{ kind: "plan", amountInr: 999, at: "2026-11-30T10:00:00Z" }], 0);
    expect(r.gst).toBe(152.39);
    expect(r.net).toBe(846.61);
  });
  it("subtracts the gateway fee only from money we collect directly", () => {
    const r = monthRow("2026-11", [{ kind: "recharge", amountInr: 100, at: "x" }, { kind: "commission", amountInr: 118, at: "x" }], 2.36);
    expect(r.gatewayFee).toBe(2.36);
    expect(r.payments).toBe(1);
  });
  it("counts a payment at 11:30 pm IST on 31 Oct in October", () => {
    expect(monthKeyIST("2026-10-31T18:00:00Z")).toBe("2026-10");
    expect(monthKeyIST("2026-10-31T18:31:00Z")).toBe("2026-11");
  });
  it("lists every month newest first, including empty ones", () => {
    const rows = monthlyRevenue([{ kind: "recharge", amountInr: 10, at: "2026-10-25T19:29:00Z" }], 0, new Date("2026-11-30T12:00:00Z"), 3);
    expect(rows.map((r) => r.key)).toEqual(["2026-11", "2026-10", "2026-09"]);
    expect(rows[1]?.gross).toBe(10);
    expect(rows[0]?.gross).toBe(0);
  });
  it("classifies plan purchases by their description", () => {
    expect(kindOf("Plan upgrade: Pay per event (payment pay_x)")).toBe("plan");
    expect(kindOf("Recharge: 100 credits")).toBe("recharge");
  });
  it("has no growth figure when last month was zero", () => {
    expect(growthPercent(100, 0)).toBeNull();
    expect(growthPercent(150, 100)).toBe(50);
  });
});
