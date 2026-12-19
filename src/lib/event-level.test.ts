import { describe, expect, it } from "vitest";
import { levelHasPapers, planFullEvent, planIncludesConferencePro, readLevel, upgradePriceInr } from "./event-level";

const none = { standard: 0, conference: 0 };

describe("which pass a new full event uses", () => {
  it("a Standard pass makes a Standard event", () => expect(planFullEvent("pay_per_event", 1, { standard: 1, conference: 0 })).toEqual({ cost: "pass", level: "standard" }));
  it("a Conference Pro pass makes a Conference Pro event", () => expect(planFullEvent("pay_per_event", 1, { standard: 0, conference: 1 })).toEqual({ cost: "pass", level: "conference_pro" }));
  it("with both kinds held, the organizer's choice is used", () => expect(planFullEvent("pay_per_event", 3, { standard: 2, conference: 1 }, "conference_pro")).toEqual({ cost: "pass", level: "conference_pro" }));
  it("a Standard pass cannot make a Conference Pro event", () => expect(planFullEvent("pay_per_event", 1, { standard: 4, conference: 0 }, "conference_pro").cost).toBe("blocked"));
  it("no pass left after the pilot means a pass must be bought", () => expect(planFullEvent("free_community", 1, none).cost).toBe("blocked"));
  it("every new event needs its own pass", () => expect(planFullEvent("pay_per_event", 2, none).cost).toBe("blocked"));
  it("Institution Pro covers every event in its year, with Conference Pro", () => expect(planFullEvent("institutional_pro", 40, none)).toEqual({ cost: "included", level: "conference_pro" }));
  it("a held Conference Pro pass can be used while the pilot is still free", () => expect(planFullEvent("pay_per_event", 0, { standard: 0, conference: 1 }, "conference_pro")).toEqual({ cost: "pass", level: "conference_pro" }));
  it("the first full event is the free pilot, at Standard level", () => expect(planFullEvent("free_community", 0, none)).toEqual({ cost: "pilot", level: "standard" }));
});

describe("what a level unlocks", () => {
  it("Standard has no papers or souvenir", () => expect(levelHasPapers("standard")).toBe(false));
  it("Conference Pro has papers and souvenir", () => expect(levelHasPapers("conference_pro")).toBe(true));
  it("an unknown level is treated as Standard", () => expect(readLevel(undefined)).toBe("standard"));
  it("only yearly and custom plans include Conference Pro", () => { expect(planIncludesConferencePro("institutional_pro")).toBe(true); expect(planIncludesConferencePro("pay_per_event")).toBe(false); });
});

describe("upgrading a Standard event", () => {
  it("costs only the difference between the two passes", () => expect(upgradePriceInr(2999, 9999)).toBe(7000));
  it("has no price until both passes are priced", () => expect(upgradePriceInr(2999, null)).toBeNull());
});
