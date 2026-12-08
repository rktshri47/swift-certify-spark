import { describe, expect, it } from "vitest";
import { addOneYear, endOfIndiaDay, isTimedTier, planValidity, renewedExpiry, RENEW_NOTICE_DAYS } from "./plan-validity";

const now = new Date("2026-12-08T06:00:00Z");

describe("plan validity", () => {
  it("only Institution Pro and Enterprise have an end date", () => {
    expect(isTimedTier("institutional_pro")).toBe(true);
    expect(isTimedTier("enterprise")).toBe(true);
    expect(isTimedTier("pay_per_event")).toBe(false);
    expect(isTimedTier("free_community")).toBe(false);
  });
  it("a yearly plan is valid for exactly one year", () => {
    expect(addOneYear(now).toISOString()).toBe("2027-12-08T06:00:00.000Z");
    expect(renewedExpiry(null, now).toISOString()).toBe("2027-12-08T06:00:00.000Z");
  });
  it("renewing early adds the year after the running one ends", () => {
    expect(renewedExpiry("2027-02-01T00:00:00Z", now).toISOString()).toBe("2028-02-01T00:00:00.000Z");
  });
  it("renewing after the end date starts a fresh year from today", () => {
    expect(renewedExpiry("2026-10-01T00:00:00Z", now).toISOString()).toBe("2027-12-08T06:00:00.000Z");
  });
  it("reminds to renew in the last 30 days", () => {
    expect(RENEW_NOTICE_DAYS).toBe(30);
    expect(planValidity({ tier: "institutional_pro", plan_expires_at: "2027-01-07T06:00:00Z" }, now).state).toBe("ending");
    expect(planValidity({ tier: "institutional_pro", plan_expires_at: "2027-01-08T06:00:01Z" }, now).state).toBe("active");
  });
  it("is expired once the end date has passed, also for a custom plan", () => {
    expect(planValidity({ tier: "enterprise", plan_expires_at: "2026-12-08T05:59:59Z" }, now).state).toBe("expired");
    const ended = planValidity({ tier: "free_community", plan_expires_at: "2026-10-01T00:00:00Z", lapsed_tier: "institutional_pro" }, now);
    expect(ended.state).toBe("expired"); expect(ended.plan).toBe("institutional_pro");
  });
  it("Free and Pay per event never show an end date", () => {
    expect(planValidity({ tier: "pay_per_event" }, now).state).toBe("none");
    expect(planValidity({ tier: "free_community" }, now).state).toBe("none");
  });
  it("a platform-chosen day runs to the end of that day in India", () => {
    expect(endOfIndiaDay("2027-03-31").toISOString()).toBe("2027-03-31T18:29:59.000Z");
  });
});
