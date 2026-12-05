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
  it("counts hosted events across organizations once each", () => {
    expect(accountCounts([], [{ events: [{ id: "one" }, { id: "two" }] }, { events: [{ id: "two" }, { id: "three" }] }]).hosted).toBe(3);
  });
});