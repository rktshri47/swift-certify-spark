import { describe, expect, it } from "vitest";
import { countsPerEvent, effectiveQuota, issuableNow, istMonthStart, quotaState } from "./quota";

const d = { free_community: 100, pay_per_event: 1000, institutional_pro: 15000, enterprise: 15000 };

describe("effectiveQuota", () => {
  it("uses the plan default when no override is set", () => expect(effectiveQuota("free_community", null, d)).toBe(100));
  it("uses the institution override when set", () => expect(effectiveQuota("free_community", 25000, d)).toBe(25000));
  it("an override of 0 means no free certificates", () => expect(effectiveQuota("enterprise", 0, d)).toBe(0));
});

describe("quotaState", () => {
  it("warns at 80% of the monthly limit", () => expect(quotaState(100, 80, 0)).toBe("near"));
  it("is fine below 80%", () => expect(quotaState(100, 79, 0)).toBe("ok"));
  it("blocks at the limit with no credits", () => expect(quotaState(100, 100, 0)).toBe("blocked"));
  it("uses credits past the limit when the wallet has some", () => expect(quotaState(100, 120, 5)).toBe("using_credits"));
});

describe("istMonthStart", () => {
  it("1 Oct 00:10 India time is already October", () => expect(istMonthStart(new Date("2026-09-30T18:40:00Z")).toISOString()).toBe("2026-09-30T18:30:00.000Z"));
});

import { freeLeft } from "./quota";
describe("freeLeft", () => {
  it("10 quota, 4 used leaves 6", () => expect(freeLeft(10, 4)).toBe(6));
  it("never below zero", () => expect(freeLeft(10, 12)).toBe(0));
});

describe("certificate credit cost from SuperAdmin", () => {
  it("cost 2: 8 free left + 100 credits = 58 certificates", () => expect(issuableNow(10, 2, 100, 2)).toBe(58));
  it("cost 0 never blocks", () => expect(quotaState(10, 10, 0, 0)).toBe("using_credits"));
  it("cost 3 with 2 credits is blocked", () => expect(quotaState(10, 10, 2, 3)).toBe("blocked"));
});

describe("allowance period by plan", () => {
  it("pay per event counts the whole event, with no monthly refill", () => expect(countsPerEvent("pay_per_event")).toBe(true));
  it.each(["free_community", "institutional_pro", "enterprise"])("%s refills every month", (t) => expect(countsPerEvent(t)).toBe(false));
});
