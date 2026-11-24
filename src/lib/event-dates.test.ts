import { describe, expect, it } from "vitest";
import { eventDateRange } from "./event-dates";
describe("eventDateRange", () => {
  it("shows start and end in Indian time", () => {
    expect(eventDateRange("2026-09-30T18:30:00Z", "2026-11-24T18:29:00Z", "long")).toBe("1 October 2026 – 24 November 2026");
  });
  it("shows one date for a single-day event", () => {
    expect(eventDateRange("2026-11-15T05:00:00Z", "2026-11-15T09:00:00Z")).toBe("15 Nov 2026");
  });
});
