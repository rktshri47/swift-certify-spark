import { afterEach, describe, expect, it } from "vitest";
import { eventDateRange, eventWhen, isoToIst, istToIso, outsideEvent } from "./event-dates";
describe("eventDateRange", () => {
  it("shows start and end in Indian time", () => {
    expect(eventDateRange("2026-09-30T18:30:00Z", "2026-11-24T18:29:00Z", "long")).toBe("1 October 2026 – 24 November 2026");
  });
  it("shows one date for a single-day event", () => {
    expect(eventDateRange("2026-11-15T05:00:00Z", "2026-11-15T09:00:00Z")).toBe("15 Nov 2026");
  });
});

describe("event times are always Indian time", () => {
  const zone = process.env["TZ"];
  afterEach(() => { if (zone === undefined) delete process.env["TZ"]; else process.env["TZ"] = zone; });
  for (const tz of ["Asia/Dubai", "Asia/Kolkata", "America/New_York"]) it(`keeps 4:00 pm typed on a computer set to ${tz}`, () => {
    process.env["TZ"] = tz;
    const saved = istToIso("2027-01-10T16:00");
    expect(saved).toBe("2027-01-10T10:30:00.000Z");
    expect(isoToIst(saved)).toBe("2027-01-10T16:00");
    expect(eventWhen(saved)).toBe("10 Jan 2027 · 4:00 pm IST");
  });
  it("keeps the date around midnight", () => { expect(isoToIst(istToIso("2027-01-10T00:15"))).toBe("2027-01-10T00:15"); });
});

describe("eventWhen", () => {
  it("shows one day with its hours", () => { expect(eventWhen(istToIso("2027-01-10T10:00"), istToIso("2027-01-10T17:00"))).toBe("10 Jan 2027 · 10:00 am – 5:00 pm IST"); });
  it("shows both days, each with its time", () => { expect(eventWhen(istToIso("2027-01-10T10:00"), istToIso("2027-01-11T17:00"))).toBe("10 Jan 2027, 10:00 am – 11 Jan 2027, 5:00 pm IST"); });
  it("shows an identical start and end once", () => { expect(eventWhen("2026-12-29T20:14:00Z", "2026-12-29T20:14:00Z")).toBe("30 Dec 2026 · 1:44 am IST"); });
  it("is empty without a start", () => { expect(eventWhen(null)).toBe(""); });
});

describe("schedule times outside the event", () => {
  const one = ["2027-01-10T16:00", "2027-01-10T19:30"] as const;
  const two = ["2027-01-10T10:00", "2027-01-11T17:00"] as const;
  it("notices a session hours before the start", () => { expect(outsideEvent("10:30", ...one)).toBe(true); expect(outsideEvent("10.30", ...one)).toBe(true); });
  it("accepts times inside, with or without pm", () => { for (const t of ["4:00", "4:30 pm", "16:30", "7 pm"]) expect(outsideEvent(t, ...one)).toBe(false); });
  it("reads the day of a longer event", () => {
    expect(outsideEvent("Day 1, 09:00", ...two)).toBe(true); expect(outsideEvent("Day 2, 09:00", ...two)).toBe(false);
    expect(outsideEvent("Day 2, 18:30", ...two)).toBe(true); expect(outsideEvent("Day 3, 11:00", ...two)).toBe(true);
  });
  it("leaves unclear text alone", () => { for (const t of ["Week 1", "After lunch", "", "09:00"]) expect(outsideEvent(t, ...two)).toBe(false); });
});
