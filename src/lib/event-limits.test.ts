import { describe, it, expect } from "vitest";
import { canCreateEvent } from "./event-limits";

describe("event limits", () => {
  it("free plan allows the first event", () => expect(canCreateEvent("free_community", 0)).toBe(true));
  it("free plan blocks a second event", () => expect(canCreateEvent("free_community", 1)).toBe(false));
  it("institutional pro is not capped", () => expect(canCreateEvent("institutional_pro", 50)).toBe(true));
  it("free plan blocks a second event for everyone", () => expect(canCreateEvent("free_community", 1)).toBe(false));
});
