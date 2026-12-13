import { describe, expect, it } from "vitest";
import { canCreateEvent, fullEventCost, fullEventCount, needsEventPass } from "./event-limits";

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

describe("certificate batches and the event limit", () => {
  it("batches are not counted as events", () => expect(fullEventCount([{ certificateOnly: true }, { certificateOnly: true }, { certificateOnly: false }])).toBe(1));
  it("a free organization with only batches still has its pilot full event", () => expect(canCreateEvent("free_community", fullEventCount([{ certificateOnly: true }, { certificateOnly: true }]))).toBe(true));
  it("many batches never use an Event Pass", () => expect(needsEventPass("pay_per_event", fullEventCount(Array.from({ length: 12 }, () => ({ certificateOnly: true }))))).toBe(false));
});

describe("turning a batch into a full event", () => {
  it("uses the pilot when no full event exists yet", () => expect(fullEventCost("free_community", 0)).toBe("pilot"));
  it("is blocked once the pilot is used and no pass is left", () => expect(fullEventCost("free_community", 1, 0)).toBe("blocked"));
  it("uses one Event Pass after the pilot", () => expect(fullEventCost("pay_per_event", 1, 2)).toBe("pass"));
  it("is included in Institutional Pro", () => expect(fullEventCost("institutional_pro", 30)).toBe("included"));
});
