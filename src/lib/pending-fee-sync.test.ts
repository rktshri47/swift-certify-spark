import { describe, expect, it } from "vitest";
import { pendingFeeUpdates } from "./event-fees";

const flat = (fee: number) => ({ isPaid: true, flatFee: fee, tiers: [], earlyBirdUntil: null });

describe("pendingFeeUpdates", () => {
  it("moves unpaid attendees from ₹250 to ₹150", () => {
    expect(pendingFeeUpdates([{ id: "a", payment_status: "pending", fee_category: null, fee_due_inr: 250 }], flat(150))).toEqual([{ id: "a", payment_status: "pending", fee_due_inr: 150 }]);
  });
  it("never changes attendees who already paid or are exempt", () => {
    expect(pendingFeeUpdates([
      { id: "p", payment_status: "paid", fee_category: null, fee_due_inr: 250 },
      { id: "e", payment_status: "exempt", fee_category: null, fee_due_inr: 0 },
    ], flat(150))).toEqual([]);
  });
  it("clears the due when the event becomes free", () => {
    expect(pendingFeeUpdates([{ id: "a", payment_status: "pending", fee_category: null, fee_due_inr: 250 }], { ...flat(0), isPaid: false })).toEqual([{ id: "a", payment_status: "not_required", fee_due_inr: 0 }]);
  });
});
