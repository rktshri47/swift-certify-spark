import { describe, it, expect } from "vitest";
import { abstractBadge, countWords } from "./abstract-rules";
const base = { title: "A study", abstractText: Array(60).fill("word").join(" "), authorAffiliation: "IIT", coAuthors: [], hasFigure: false, figureCaption: null, keywords: ["x"], wordLimit: 300 };
describe("abstract badges", () => {
  it("complete abstract is green", () => expect(abstractBadge(base).badge).toBe("ready"));
  it("figure without caption is yellow", () => expect(abstractBadge({ ...base, hasFigure: true }).badge).toBe("attention"));
  it("over the word limit is red", () => expect(abstractBadge({ ...base, abstractText: Array(301).fill("w").join(" ") }).badge).toBe("action"));
  it("counts words", () => expect(countWords("  a b   c ")).toBe(3));
});
