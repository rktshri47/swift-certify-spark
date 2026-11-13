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

import { bankStatusAfterEdit, canPayToAccount, pickEventAccount } from "./payout-ledger";
describe("bank accounts", () => {
  it("event uses its chosen account, else the primary", () => {
    const a = [{ id: "x", isPrimary: false }, { id: "p", isPrimary: true }];
    expect(pickEventAccount(a, "x")).toBe("x");
    expect(pickEventAccount(a, null)).toBe("p");
    expect(pickEventAccount(a, "gone")).toBe("p");
  });
  it("changing account number needs re-verification", () => {
    expect(bankStatusAfterEdit({ status: "verified", holder: "A", account: "123456", ifsc: "SBIN0001234" }, { holder: "A", account: "999999", ifsc: "SBIN0001234" })).toBe("pending");
    expect(bankStatusAfterEdit({ status: "verified", holder: "A", account: "123456", ifsc: "SBIN0001234" }, { holder: "a", account: "123456", ifsc: "sbin0001234" })).toBe("verified");
  });
  it("money goes only to verified accounts", () => {
    expect(canPayToAccount("verified")).toBe(true);
    expect(canPayToAccount("pending")).toBe(false);
    expect(canPayToAccount("rejected")).toBe(false);
  });
});
