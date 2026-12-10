import { describe, expect, it } from "vitest";
import { batchDates, batchProblem, hubHomeTab, hubTabAllowed, visibilityFor } from "./event-kind";

describe("certificate batch", () => {
  it("never gets a public page or sign-up, whatever is asked", () =>
    expect(visibilityFor(true, { isPublished: true, isRegistrationOpen: true, isCompleted: false })).toEqual({ isPublished: false, isRegistrationOpen: false }));
  it("a full event keeps the organizer's switches", () =>
    expect(visibilityFor(false, { isPublished: true, isRegistrationOpen: true, isCompleted: false })).toEqual({ isPublished: true, isRegistrationOpen: true }));
  it("a completed full event closes sign-up", () =>
    expect(visibilityFor(false, { isPublished: true, isRegistrationOpen: true, isCompleted: true }).isRegistrationOpen).toBe(false));
  it("asks only for a name and a date", () => {
    expect(batchProblem("Executive election 2026-28", "2026-12-10")).toBeNull();
    expect(batchProblem("ab", "2026-12-10")).not.toBeNull();
    expect(batchProblem("Executive election", "")).not.toBeNull();
  });
  it("lasts the one chosen day", () => expect(batchDates("2026-12-10")).toEqual({ startDate: "2026-12-10T10:00", endDate: "2026-12-10T17:00" }));
});

describe("certificate batch hub", () => {
  it("shows only People, Certificates and Settings", () => {
    expect(["overview", "accounts", "participants", "gate", "certificates", "papers", "settings"].filter((t) => hubTabAllowed(true, t))).toEqual(["participants", "certificates", "settings"]);
  });
  it("opens on People, while a full event opens on Overview with every section", () => {
    expect(hubHomeTab(true)).toBe("participants");
    expect(hubHomeTab(false)).toBe("overview");
    expect(hubTabAllowed(false, "gate")).toBe(true);
  });
});
