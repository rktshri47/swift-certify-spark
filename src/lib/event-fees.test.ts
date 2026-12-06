import { describe, expect, it } from "vitest";
import { feeFor, publicFeeRows } from "./event-fees";

const tiers = [{ name: "Student", fee: 500, earlyFee: 300 }, { name: "Faculty", fee: 1000, earlyFee: 800 }];
const until = "2026-10-15T23:59:59+05:30";

describe("feeFor", () => {
  it("charges early-bird fee before the deadline", () => {
    expect(feeFor({ flatFee: 0, tiers, earlyBirdUntil: until, category: "Faculty", now: new Date("2026-10-10T10:00:00+05:30") })).toEqual({ amount: 800, early: true });
  });
  it("charges regular fee after the deadline", () => {
    expect(feeFor({ flatFee: 0, tiers, earlyBirdUntil: until, category: "Faculty", now: new Date("2026-10-16T10:00:00+05:30") })).toEqual({ amount: 1000, early: false });
  });
  it("uses the category's own fee", () => {
    expect(feeFor({ flatFee: 0, tiers, earlyBirdUntil: null, category: "Student" }).amount).toBe(500);
  });
});

import { earlyBirdWarning } from "./event-fees";
describe("earlyBirdWarning", () => {
  const now = new Date("2026-10-18T13:00:00");
  it("warns when early-bird date already passed for an upcoming event", () => {
    expect(earlyBirdWarning({ earlyBirdDate: "2026-10-17", eventStart: "2026-11-01T10:00", eventEnded: false, now })).toMatch(/already passed/);
  });
  it("stays quiet for an ended event (back-dated record)", () => {
    expect(earlyBirdWarning({ earlyBirdDate: "2026-10-17", eventStart: "2026-10-18T11:00", eventEnded: true, now })).toBeNull();
  });
  it("warns when early-bird ends after the event starts", () => {
    expect(earlyBirdWarning({ earlyBirdDate: "2026-11-05", eventStart: "2026-11-01T10:00", eventEnded: false, now })).toMatch(/after the event starts/);
  });
});

import { paymentFieldsFor } from "./event-fees";
describe("organizer fee choice", () => {
  it("exempt means nothing is due", () => { expect(paymentFieldsFor("exempt", 500)).toMatchObject({ payment_status: "exempt", fee_due_inr: 0 }); });
  it("already paid records the full fee", () => { expect(paymentFieldsFor("paid", 500)).toMatchObject({ payment_status: "paid", amount_paid_inr: 500 }); });
  it("pending keeps the fee due for the counter", () => { expect(paymentFieldsFor("pending", 200)).toMatchObject({ payment_status: "pending", fee_due_inr: 200 }); });
});

import { feeBlocksCertificate } from "./event-fees";
describe("No Fee = No Certificate", () => {
  it("blocks only pending fees", () => {
    expect(feeBlocksCertificate("pending")).toBe(true);
    expect(feeBlocksCertificate("paid")).toBe(false);
    expect(feeBlocksCertificate("exempt")).toBe(false);
    expect(feeBlocksCertificate("not_required")).toBe(false);
  });
});

describe("single-fee early bird", () => {
  const until = "2026-10-15T23:59:59+05:30";
  it("charges the early fee till the last date", () => {
    expect(feeFor({ flatFee: 500, tiers: [], earlyBirdUntil: until, flatEarlyFee: 400, now: new Date("2026-10-10T10:00:00+05:30") }).amount).toBe(400);
  });
  it("charges the regular fee after the last date", () => {
    expect(feeFor({ flatFee: 500, tiers: [], earlyBirdUntil: until, flatEarlyFee: 400, now: new Date("2026-10-16T10:00:00+05:30") }).amount).toBe(500);
  });
});

describe("public fee list", () => {
  const tiers = [{ name: "Students", fee: 500, earlyFee: 200 }, { name: "Faculty", fee: 1000, earlyFee: null }];
  it("shows nothing for a free event", () => {
    expect(publicFeeRows({ isPaid: false, flatFee: 500, tiers, earlyBirdUntil: null })).toEqual([]);
  });
  it("lists every category with its regular fee", () => {
    expect(publicFeeRows({ isPaid: true, flatFee: 0, tiers, earlyBirdUntil: null })).toEqual([{ name: "Students", amount: 500, regular: null }, { name: "Faculty", amount: 1000, regular: null }]);
  });
  it("shows the early fee only until the early-bird date", () => {
    const fee = { isPaid: true, flatFee: 0, tiers, earlyBirdUntil: "2026-12-15T18:29:59.000Z" };
    expect(publicFeeRows(fee, new Date("2026-12-10T00:00:00Z"))[0]).toEqual({ name: "Students", amount: 200, regular: 500 });
    expect(publicFeeRows(fee, new Date("2026-12-16T00:00:00Z"))[0]).toEqual({ name: "Students", amount: 500, regular: null });
  });
  it("shows one row for a single fee", () => {
    expect(publicFeeRows({ isPaid: true, flatFee: 300, tiers: [], earlyBirdUntil: null })).toEqual([{ name: "Registration", amount: 300, regular: null }]);
  });
});
