import { describe, expect, it } from "vitest";
import { summarize, type ReportRow } from "./event-report";

const row = (p: Partial<ReportRow>): ReportRow => ({ name: "A", mobile: "1", email: null, certificateId: "X", category: "Student", role: "participant", spot: false, paymentStatus: null, paymentMode: null, feeDue: 0, amountPaid: 0, collectedBy: null, paidAt: null, reference: null, checkedIn: false, checkedInAt: null, registeredAt: "2026-10-10T00:00:00Z", certificateIssued: false, ...p });

describe("event accounts summary", () => {
  it("counts collected cash and UPI separately", () => {
    const s = summarize([row({ paymentStatus: "paid", paymentMode: "cash", amountPaid: 500 }), row({ paymentStatus: "paid", paymentMode: "upi", amountPaid: 300 })]);
    expect(s.collected).toBe(800);
    expect(s.byMode.find((b) => b.key === "cash")?.amount).toBe(500);
    expect(s.byMode.find((b) => b.key === "upi")?.amount).toBe(300);
  });
  it("complimentary adds nothing to collected or pending", () => {
    const s = summarize([row({ paymentStatus: "exempt" })]);
    expect(s.exemptCount).toBe(1); expect(s.collected).toBe(0); expect(s.pendingAmount).toBe(0);
  });
  it("pending fee totals the amount still due", () => {
    const s = summarize([row({ paymentStatus: "pending", feeDue: 500 }), row({ paymentStatus: "pending", feeDue: 200 })]);
    expect(s.pendingAmount).toBe(700); expect(s.pendingCount).toBe(2);
  });
});
