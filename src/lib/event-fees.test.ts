import { describe, expect, it } from "vitest";
import { feeFor } from "./event-fees";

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
