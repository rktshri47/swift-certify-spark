import { describe, expect, it } from "vitest";
import { isMinorNameFix, issuedEditProblem } from "./issued-lock";

const before = { name: "Ramesh Kumar", mobile: "+919999999999", email: "r@x.in" };
describe("issued certificate lock", () => {
  it("allows a small spelling fix", () => { expect(isMinorNameFix("Ramesh Kumar", "Ramesh Kumaar")).toBe(true); });
  it("allows adding a surname", () => { expect(isMinorNameFix("Ramesh", "Ramesh Kumar")).toBe(true); });
  it("blocks a different person's name", () => { expect(isMinorNameFix("Ramesh Kumar", "Suresh Sharma")).toBe(false); });
  it("blocks changing mobile after issue", () => { expect(issuedEditProblem(true, before, { ...before, mobile: "+918888888888" })).not.toBeNull(); });
  it("blocks changing email after issue", () => { expect(issuedEditProblem(true, before, { ...before, email: "s@x.in" })).not.toBeNull(); });
  it("allows any change before issue", () => { expect(issuedEditProblem(false, before, { name: "Suresh", mobile: "+918888888888", email: "s@x.in" })).toBeNull(); });
});
