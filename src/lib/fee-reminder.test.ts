import { describe, it, expect } from "vitest";
import { needsFeeReminder } from "./fee-reminder";
const base = { payment_status: "pending", fee_due_inr: 250, email: "a@x.in" };
describe("fee reminder recipients", () => {
  it("sends to unpaid with fee due", () => expect(needsFeeReminder(base)).toBe(true));
  it("skips paid", () => expect(needsFeeReminder({ ...base, payment_status: "paid" })).toBe(false));
  it("skips waived", () => expect(needsFeeReminder({ ...base, payment_status: "waived" })).toBe(false));
  it("skips zero fee", () => expect(needsFeeReminder({ ...base, fee_due_inr: 0 })).toBe(false));
  it("skips placeholder email", () => expect(needsFeeReminder({ ...base, email: "9199@spot.cergema.local" })).toBe(false));
});
