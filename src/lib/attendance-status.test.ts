import { describe, expect, it } from "vitest";
import { attendanceStatus, attendedMinutes, decimalHours, formatDuration } from "./attendance-status";

describe("attendanceStatus", () => {
  it("is verified when checked in with a timestamp", () => expect(attendanceStatus(true, "2026-11-18T05:10:00Z")).toEqual({ verified: true, checkedInAt: "2026-11-18T05:10:00Z", checkedOutAt: null, minutes: null }));
  it("is not verified when never checked in", () => expect(attendanceStatus(false, null)).toEqual({ verified: false }));
  it("is not verified if checked in but timestamp missing (defensive)", () => expect(attendanceStatus(true, null)).toEqual({ verified: false }));
  it("adds hours when an exit scan exists", () => expect(attendanceStatus(true, "2026-11-18T05:10:00Z", "2026-11-18T08:30:00Z")).toEqual({ verified: true, checkedInAt: "2026-11-18T05:10:00Z", checkedOutAt: "2026-11-18T08:30:00Z", minutes: 200 }));
  it("ignores an exit scan earlier than entry", () => expect(attendanceStatus(true, "2026-11-18T05:10:00Z", "2026-11-18T05:00:00Z")).toEqual({ verified: true, checkedInAt: "2026-11-18T05:10:00Z", checkedOutAt: null, minutes: null }));
});

describe("attendedMinutes", () => {
  it("rounds down to whole minutes", () => expect(attendedMinutes("2026-11-18T05:00:00Z", "2026-11-18T05:45:59Z")).toBe(45));
  it("is null without both scans", () => { expect(attendedMinutes(null, "2026-11-18T05:00:00Z")).toBeNull(); expect(attendedMinutes("2026-11-18T05:00:00Z", null)).toBeNull(); });
  it("is null for bad dates", () => expect(attendedMinutes("nope", "2026-11-18T05:00:00Z")).toBeNull());
});

describe("formatDuration / decimalHours", () => {
  it("formats", () => { expect(formatDuration(200)).toBe("3 h 20 min"); expect(formatDuration(120)).toBe("2 h"); expect(formatDuration(45)).toBe("45 min"); });
  it("converts to decimal hours", () => expect(decimalHours(200)).toBe(3.33));
});
