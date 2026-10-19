import { describe, expect, it } from "vitest";
import { attendanceStatus } from "./attendance-status";

describe("attendanceStatus", () => {
  it("is verified when checked in with a timestamp", () => expect(attendanceStatus(true, "2026-11-18T05:10:00Z")).toEqual({ verified: true, checkedInAt: "2026-11-18T05:10:00Z" }));
  it("is not verified when never checked in", () => expect(attendanceStatus(false, null)).toEqual({ verified: false }));
  it("is not verified if checked in but timestamp missing (defensive)", () => expect(attendanceStatus(true, null)).toEqual({ verified: false }));
});
