import { describe, expect, it } from "vitest";
import { parsePaymentStatus, feeBadge } from "./roster-fee";

describe("parsePaymentStatus", () => {
  it("paid words", () => { expect(parsePaymentStatus("Paid")).toBe("paid"); expect(parsePaymentStatus("yes")).toBe("paid"); expect(parsePaymentStatus("done")).toBe("paid"); });
  it("pending words", () => { expect(parsePaymentStatus("Pending")).toBe("pending"); expect(parsePaymentStatus("unpaid")).toBe("pending"); expect(parsePaymentStatus("no")).toBe("pending"); });
  it("exempt words", () => { expect(parsePaymentStatus("Exempt")).toBe("exempt"); expect(parsePaymentStatus("free")).toBe("exempt"); expect(parsePaymentStatus("complimentary")).toBe("exempt"); });
  it("blank is no fee info", () => { expect(parsePaymentStatus("")).toBeNull(); });
});

describe("feeBadge", () => {
  it("paid online shows amount and mode", () => {
    expect(feeBadge({ paymentStatus: "paid", paymentMode: "online", amountPaid: 250, feeDue: 250 }))
      .toEqual({ tone: "paid", label: "₹250 Paid (Online)" });
  });
  it("paid at the gate shows cash", () => {
    expect(feeBadge({ paymentStatus: "paid", paymentMode: "cash", amountPaid: 500, feeDue: 500 }))
      .toEqual({ tone: "paid", label: "₹500 Paid (Cash)" });
  });
  it("paid with no recorded mode has no suffix", () => {
    expect(feeBadge({ paymentStatus: "paid", paymentMode: null, amountPaid: 0, feeDue: 200 }))
      .toEqual({ tone: "paid", label: "₹200 Paid" });
  });
  it("paid with no mode but amount shows the amount", () => {
    expect(feeBadge({ paymentStatus: "paid", paymentMode: null, amountPaid: 200, feeDue: 200 }))
      .toEqual({ tone: "paid", label: "₹200 Paid" });
  });
  it("free-of-charge paid shows only the mode", () => {
    expect(feeBadge({ paymentStatus: "paid", paymentMode: "online", amountPaid: 0, feeDue: 0 }))
      .toEqual({ tone: "paid", label: "Paid (Online)" });
  });
  it("exempt shows waived", () => {
    expect(feeBadge({ paymentStatus: "exempt", paymentMode: null, amountPaid: 0, feeDue: 250 }))
      .toEqual({ tone: "waived", label: "Fee waived" });
  });
  it("pending keeps the lock warning", () => {
    expect(feeBadge({ paymentStatus: "pending", paymentMode: null, amountPaid: 0, feeDue: 250 }))
      .toEqual({ tone: "pending", label: "Fee pending · certificate locked" });
  });
  it("no fee required shows nothing", () => {
    expect(feeBadge({ paymentStatus: "not_required", paymentMode: null, amountPaid: 0, feeDue: 0 })).toBeNull();
  });
});

import { matchesFeeFilter } from "./roster-fee";
describe("roster fee filter", () => {
  it("pending shows only people with money still due", () => {
    expect(matchesFeeFilter({ paymentStatus: "pending", feeDue: 250 }, "pending")).toBe(true);
    expect(matchesFeeFilter({ paymentStatus: "pending", feeDue: 0 }, "pending")).toBe(false);
    expect(matchesFeeFilter({ paymentStatus: "paid", feeDue: 250 }, "pending")).toBe(false);
  });
  it("complimentary shows only waived people", () => {
    expect(matchesFeeFilter({ paymentStatus: "exempt" }, "exempt")).toBe(true);
    expect(matchesFeeFilter({ paymentStatus: "paid" }, "exempt")).toBe(false);
  });
});
