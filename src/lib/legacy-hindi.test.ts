import { describe, expect, it } from "vitest";
import { krutiToUnicode, looksLikeKruti, normalizeText } from "./legacy-hindi";
import { isConfident, parseAbstractText } from "./abstract-parse";

describe("legacy Hindi", () => {
  it("converts Kruti words", () => {
    expect(krutiToUnicode("'kks/k lkj")).toBe("शोध सार");
    expect(krutiToUnicode("fdlku")).toBe("किसान");
    expect(krutiToUnicode("dk;Z")).toBe("कार्य");
    expect(krutiToUnicode("Hkkjr esa")).toBe("भारत में");
  });
  it("detects Kruti but leaves English and Unicode Hindi alone", () => {
    expect(looksLikeKruti("Hkkjr esa xzkeh.k fodkl dk v/;;u")).toBe(true);
    expect(looksLikeKruti("A study of rural development in India")).toBe(false);
    expect(normalizeText("भारत में ग्रामीण विकास").converted).toBe(false);
  });
});

describe("free abstract reader", () => {
  it("finds title, abstract and keywords", () => {
    const body = Array(40).fill("data").join(" ");
    const p = parseAbstractText(`Water quality of Gomti river\nRam Kumar\nLucknow University ram@x.in\nAbstract: ${body}\nKeywords: water, river, health`);
    expect(p.title).toBe("Water quality of Gomti river");
    expect(p.keywords).toEqual(["water", "river", "health"]);
    expect(p.authors[0]?.email).toBe("ram@x.in");
    expect(isConfident(p)).toBe(true);
  });
});
