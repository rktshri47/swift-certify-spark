import { describe, expect, it } from "vitest";
import { canRecordInstallment, payoutSummary } from "./payout-ledger";

describe("payout ledger", () => {
  it("one partial installment leaves the rest outstanding", () => {
    const s = payoutSummary({ onlineCollected: 10000, gatewayFeePercent: 2, platformFeePercent: 0, entries: [{ amount: 5000 }] });
    expect(s.netPayable).toBe(9800); expect(s.balance).toBe(4800); expect(s.status).toBe("partial");
  });
  it("installments adding up to net payable mark it settled", () => {
    const s = payoutSummary({ onlineCollected: 10000, gatewayFeePercent: 2, platformFeePercent: 0, entries: [{ amount: 5000 }, { amount: 4800 }] });
    expect(s.balance).toBe(0); expect(s.status).toBe("settled"); expect(s.installments).toBe(2);
  });
  it("no installment yet is pending", () => {
    expect(payoutSummary({ onlineCollected: 500, gatewayFeePercent: 2, platformFeePercent: 0, entries: [] }).status).toBe("pending");
  });
  it("cannot pay more than the balance", () => {
    expect(canRecordInstallment(4801, 4800)).toBe(false);
    expect(canRecordInstallment(4800, 4800)).toBe(true);
  });
});
