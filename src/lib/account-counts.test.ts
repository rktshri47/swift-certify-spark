import { describe, expect, it } from "vitest";
import { accountCounts } from "./account-counts";

const registrations = [
  { isCompleted: false, issued: true },
  { isCompleted: false, issued: false },
  { isCompleted: true, issued: true },
  { isCompleted: true, issued: true },
];

describe("account navigation counts", () => {
  it("counts two unfinished registrations as upcoming", () => {
    expect(accountCounts(registrations, []).upcoming).toBe(2);
  });
  it("counts three issued certificates, not two completed registrations", () => {
    expect(accountCounts(registrations, []).certificates).toBe(3);
  });
  it("counts a private issued certificate without listing its event as upcoming", () => {
    const counts = accountCounts([{ isCompleted: false, issued: true, isPublished: false }], []);
    expect(counts.certificates).toBe(1);
    expect(counts.upcoming).toBe(0);
  });
  it("does not count an event that has ended as upcoming, even without a certificate", () => {
    const reg = { isCompleted: false, issued: false, startDate: "2027-01-10T04:30:00Z", endDate: "2027-01-10T11:30:00Z" };
    expect(accountCounts([reg], [], Date.parse("2027-01-10T11:00:00Z")).upcoming).toBe(1);
    expect(accountCounts([reg], [], Date.parse("2027-01-10T12:00:00Z")).upcoming).toBe(0);
  });
  it("counts hosted events across organizations once each", () => {
    expect(accountCounts([], [{ events: [{ id: "one" }, { id: "two" }] }, { events: [{ id: "two" }, { id: "three" }] }]).hosted).toBe(3);
  });
});