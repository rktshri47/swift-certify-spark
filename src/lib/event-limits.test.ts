import { describe, expect, it } from "vitest";
import { canCreateEvent, needsEventPass } from "./event-limits";

describe("event limits", () => {
  it("free plan allows the first event", () => expect(canCreateEvent("free_community", 0)).toBe(true));
  it("free plan blocks a second event without a pass", () => expect(canCreateEvent("free_community", 1)).toBe(false));
  it("institutional pro is not capped", () => expect(canCreateEvent("institutional_pro", 50)).toBe(true));
  it("pay per event blocks the next event with no pass", () => expect(canCreateEvent("pay_per_event", 2, 0)).toBe(false));
  it("one pass allows one more event", () => expect(canCreateEvent("pay_per_event", 2, 1)).toBe(true));
  it("pass is used only after the pilot event", () => {
    expect(needsEventPass("pay_per_event", 0)).toBe(false);
    expect(needsEventPass("pay_per_event", 1)).toBe(true);
    expect(needsEventPass("enterprise", 9)).toBe(false);
  });
});
