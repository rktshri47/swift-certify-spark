import { describe, it, expect } from "vitest";
import { abstractBadge, countWords } from "./abstract-rules";
const base = { title: "A study", abstractText: Array(60).fill("word").join(" "), authorAffiliation: "IIT", coAuthors: [], hasFigure: false, figureCaption: null, keywords: ["x"], wordLimit: 300 };
describe("abstract badges", () => {
  it("complete abstract is green", () => expect(abstractBadge(base).badge).toBe("ready"));
  it("figure without caption is yellow", () => expect(abstractBadge({ ...base, hasFigure: true }).badge).toBe("attention"));
  it("over the word limit is red", () => expect(abstractBadge({ ...base, abstractText: Array(301).fill("w").join(" ") }).badge).toBe("action"));
  it("counts words", () => expect(countWords("  a b   c ")).toBe(3));
});

import { souvenirPlan } from "./abstract-rules";
const it2 = (id: string, o: Partial<{ status: string; inSouvenir: boolean; badge: "ready" | "attention" | "action"; paymentStatus: string | null }> = {}) => ({ id, status: "accepted_oral", inSouvenir: true, badge: "ready" as const, paymentStatus: "paid", ...o });
describe("souvenir compile", () => {
  it("charges credits per abstract only once", () => {
    const p = souvenirPlan([it2("a"), it2("b"), it2("c")], ["a", "b"], false, 5);
    expect(p.newIds).toEqual(["c"]); expect(p.cost).toBe(5);
  });
  it("50 new abstracts at 5 credits cost 250", () => expect(souvenirPlan(Array.from({ length: 50 }, (_, i) => it2(String(i))), [], false, 5).cost).toBe(250));
  it("blocks compile while any included abstract is not green", () => expect(souvenirPlan([it2("a"), it2("b", { badge: "attention" })], [], false, 5).canCompile).toBe(false));
  it("excluded and unaccepted abstracts are not charged", () => expect(souvenirPlan([it2("a", { inSouvenir: false }), it2("b", { status: "submitted" }), it2("c")], [], false, 5).cost).toBe(5));
  it("fee-pending authors are left out when organizer chooses paid-only", () => expect(souvenirPlan([it2("a", { paymentStatus: "pending" }), it2("b")], [], true, 5).includedIds).toEqual(["b"]));
});

import { paperStage } from "./abstract-rules";
const st = (o: Partial<Parameters<typeof paperStage>[0]> = {}) => paperStage({ status: "accepted_oral", inSouvenir: true, abstractText: "some text", badge: "ready", feePending: false, ...o }).stage;
describe("paper card colour", () => {
  it("green only when accepted, in the book, complete and fee settled", () => expect(st()).toBe("ready"));
  it("a complete paper not yet decided is under review, not green", () => expect(st({ status: "submitted" })).toBe("review"));
  it("title without abstract is awaited", () => expect(st({ status: "submitted", abstractText: " " })).toBe("awaited"));
  it("accepted but left out of the book is excluded", () => expect(st({ inSouvenir: false })).toBe("excluded"));
  it("not selected has its own colour even without text", () => expect(st({ status: "rejected", abstractText: "" })).toBe("rejected"));
  it("correction asked, gaps or pending fee need attention", () => {
    expect(st({ status: "revision_needed" })).toBe("attention"); expect(st({ badge: "attention" })).toBe("attention"); expect(st({ feePending: true })).toBe("attention");
  });
});
