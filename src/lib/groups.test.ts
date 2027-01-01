import { describe, expect, it } from "vitest";
import { cleanGroupName, groupStep, groupsLocked, lockDayToIso, lockIsoToDay } from "./groups";
import { certificateGroupDisplay, certificateGroupLine } from "./participant-roles";

const at = (iso: string) => new Date(iso).getTime();
const now = at("2027-01-10T06:00:00Z");
const facts = (p: Partial<Parameters<typeof groupStep>[0]> = {}) => ({ enabled: true, inGroup: false, paymentStatus: "not_required", lockAt: null, completed: false, issued: false, ...p });

describe("groupStep", () => {
  it("offers Create group only when the organizer allows groups", () => {
    expect(groupStep(facts({ enabled: false }), now)).toBe("off");
    expect(groupStep(facts(), now)).toBe("create");
  });
  it("asks for the fee first; paid and waived people may create", () => {
    expect(groupStep(facts({ paymentStatus: "pending" }), now)).toBe("fee");
    expect(groupStep(facts({ paymentStatus: "paid" }), now)).toBe("create");
    expect(groupStep(facts({ paymentStatus: "exempt" }), now)).toBe("create");
  });
});

describe("groupsLocked", () => {
  it("locks after the chosen day ends in Indian time", () => {
    const lockAt = lockDayToIso("2027-01-10");
    expect(groupsLocked({ lockAt, completed: false, issued: false }, at("2027-01-10T18:29:00Z"))).toBe(false);
    expect(groupsLocked({ lockAt, completed: false, issued: false }, at("2027-01-10T18:30:00Z"))).toBe(true);
    expect(lockIsoToDay(lockAt)).toBe("2027-01-10");
  });
  it("locks when the event is completed or the certificate is issued", () => {
    expect(groupsLocked({ lockAt: null, completed: true, issued: false }, now)).toBe(true);
    expect(groupsLocked({ lockAt: null, completed: false, issued: true }, now)).toBe(true);
  });
});

it("tidies spaces in a group name", () => expect(cleanGroupName("  Team   Rudra ")).toBe("Team Rudra"));

describe("group on the certificate", () => {
  const lead = { groupName: "Team Rudra", groupRole: "lead" };
  it("follows the organizer's choice", () => {
    expect(certificateGroupLine(lead, "off")).toBeNull();
    expect(certificateGroupLine(lead, "name")).toBe("Team Rudra");
    expect(certificateGroupLine(lead, "name_role")).toBe("Team Rudra — Lead");
    expect(certificateGroupLine({ ...lead, groupRole: "member" }, "name_role")).toBe("Team Rudra — Member");
  });
  it("prints nothing for people without a group or on designs saved earlier", () => {
    expect(certificateGroupLine({ groupName: null }, "name")).toBeNull();
    expect(certificateGroupDisplay({ layout: {} })).toBe("off");
  });
});
