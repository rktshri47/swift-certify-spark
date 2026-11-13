import { describe, it, expect } from "vitest";
import { mergeCommittee, normalizeCommittee } from "./committee";
describe("committee", () => {
  it("converts old flat list into one group", () => {
    expect(normalizeCommittee([{ name: "A", role: "Convener" }])).toEqual([{ group: "Organizing team", names: "A, Convener" }]);
  });
  it("merge keeps souvenir additions and adds new event names", () => {
    const r = mergeCommittee([{ group: "Patrons", names: "X\nBookOnly" }], [{ group: "patrons", names: "X\nY" }, { group: "Advisory", names: "Z" }]);
    expect(r).toEqual([{ group: "Patrons", names: "X\nBookOnly\nY" }, { group: "Advisory", names: "Z" }]);
  });
});
