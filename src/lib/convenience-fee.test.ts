import { describe, expect, it } from "vitest";
import { feeOrderNotes, onlinePaidFields, ratesFor, splitFee } from "./convenience-fee";
import { payoutSummary } from "./payout-ledger";

const rates = { gateway: 2.49, platform: 1.49 };

describe("who pays the online charge", () => {
  it("participant pays: ₹20.73 is added and the organizer receives the full ₹500", () => {
    expect(splitFee(500, rates, true)).toEqual({ fee: 500, convenienceFee: 20.73, total: 520.73, organizerGets: 500 });
  });
  it("organizer pays: the participant pays ₹500 and the organizer receives ₹480.10", () => {
    expect(splitFee(500, rates, false)).toEqual({ fee: 500, convenienceFee: 0, total: 500, organizerGets: 480.1 });
  });
  it("the charges on the whole payment never exceed the convenience fee", () => {
    for (const fee of [1, 99, 250, 500, 999, 2500, 10000]) {
      const s = splitFee(fee, rates, true);
      expect(s.total * (1 - 0.0398)).toBeGreaterThanOrEqual(fee - 1e-6);
    }
  });
  it("an event's own rates win over the platform default", () => {
    expect(ratesFor({ gateway_fee_percent: 2, platform_fee_percent: null }, { default_gateway_fee_percent: 2.49, default_platform_fee_percent: 1.49 })).toEqual({ gateway: 2, platform: 1.49 });
  });
});

describe("recording an online payment", () => {
  it("keeps the event fee and the convenience fee apart", () => {
    const notes = feeOrderNotes("p", splitFee(500, rates, true), true);
    expect(onlinePaidFields({ amountInr: 520.73, notes }, "pay_1")).toMatchObject({ payment_status: "paid", amount_paid_inr: 500, convenience_fee_inr: 20.73 });
  });
  it("records no convenience fee when the organizer pays, or for an order made before this option", () => {
    expect(onlinePaidFields({ amountInr: 500, notes: feeOrderNotes("p", splitFee(500, rates, false), false) }, "pay_1")).toMatchObject({ amount_paid_inr: 500, convenience_fee_inr: null });
  });
});

describe("payout", () => {
  it("takes charges only from fees whose charges the participant did not pay", () => {
    const s = payoutSummary({ onlineCollected: 1000, coveredFees: 500, gatewayFeePercent: 2.49, platformFeePercent: 1.49, entries: [] });
    expect(s).toMatchObject({ gross: 1000, gatewayFee: 12.45, platformFee: 7.45, netPayable: 980.1 });
  });
});
