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

import { allowanceFor, batchOnFreeAllowance } from "./quota";
describe("certificate batch allowance", () => {
  const defaults = { free_community: 50, pay_per_event: 250, institutional_pro: 1000, enterprise: 1000 };
  it("a pay-per-event batch gets the Free monthly certificates, not the Event Pass ones", () => expect(allowanceFor("pay_per_event", null, defaults, true)).toBe(50));
  it("a pay-per-event full event keeps its Event Pass certificates", () => expect(allowanceFor("pay_per_event", null, defaults, false)).toBe(250));
  it("a batch counts per month, a pay-per-event full event per event", () => { expect(countsPerEvent("pay_per_event", true)).toBe(false); expect(countsPerEvent("pay_per_event", false)).toBe(true); });
  it("Free and Pro batches follow their own monthly plan", () => { expect(batchOnFreeAllowance("free_community", true)).toBe(false); expect(allowanceFor("institutional_pro", null, defaults, true)).toBe(1000); });
  it("50 free used, wallet of 150 credits at 5 each covers 30 more", () => expect(issuableNow(50, 50, 150, 5)).toBe(30));
});

describe("separate per-event pass allowances", () => {
  const defaults = { ...d, pay_per_event: 500, conference_pro: 1000 };
  it("Standard uses its configured total", () => expect(allowanceFor("pay_per_event", null, defaults, false, "standard")).toBe(500));
  it("Conference Pro uses its own configured total", () => expect(allowanceFor("pay_per_event", null, defaults, false, "conference_pro")).toBe(1000));
  it("a Conference Pro batch still uses the shared Free monthly allowance", () => expect(allowanceFor("pay_per_event", null, defaults, true, "conference_pro")).toBe(100));
  it("special organization limits still win for a full event", () => expect(allowanceFor("pay_per_event", 700, defaults, false, "conference_pro")).toBe(700));
  it("upgrading retains usage and only increases the event total", () => { expect(freeLeft(allowanceFor("pay_per_event", null, defaults, false, "conference_pro"), 450)).toBe(550); });
  it("Institution Pro keeps its monthly allowance regardless of event level", () => expect(allowanceFor("institutional_pro", null, defaults, false, "conference_pro")).toBe(15000));
});
