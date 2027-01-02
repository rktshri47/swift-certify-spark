import { describe, expect, it } from "vitest";
import { refundAmounts } from "./refund-amounts";

describe("participant cancellation refund amounts", () => {
  it("keeps the full paid amount but excludes the convenience fee from eligibility", () => {
    expect(refundAmounts(500, 20.73)).toEqual({ eligibleFee: 500, nonRefundable: 20.73, totalPaid: 520.73 });
  });
  it("preserves the full fee when the organizer bore the charge", () => {
    expect(refundAmounts(500, null)).toEqual({ eligibleFee: 500, nonRefundable: 0, totalPaid: 500 });
  });
});