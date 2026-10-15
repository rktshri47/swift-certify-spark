import { describe, expect, it } from "vitest";
import { effectiveQuota } from "./quota";

const d = { free_community: 100, pay_per_event: 1000, institutional_pro: 15000, enterprise: 15000 };

describe("effectiveQuota", () => {
  it("uses the plan default when no override is set", () => expect(effectiveQuota("free_community", null, d)).toBe(100));
  it("uses the institution override when set", () => expect(effectiveQuota("free_community", 25000, d)).toBe(25000));
  it("an override of 0 means no free certificates", () => expect(effectiveQuota("enterprise", 0, d)).toBe(0));
});
