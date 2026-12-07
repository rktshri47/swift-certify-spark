import { describe, expect, it } from "vitest";
import { signatureTextWidth } from "@/lib/certificate-template";

describe("signature name and designation width", () => {
  const three = [{ x: 0.22, y: 0.82 }, { x: 0.5, y: 0.82 }, { x: 0.78, y: 0.82 }];
  it("three signatures in a row never reach into each other", () => {
    three.forEach((s, i) => three.forEach((o, j) => { if (j > i) expect(signatureTextWidth(three, i) / 2 + signatureTextWidth(three, j) / 2).toBeLessThan(Math.abs(o.x - s.x)); }));
  });
  it("a single signature gets a wide column", () => { expect(signatureTextWidth([{ x: 0.5, y: 0.82 }], 0)).toBe(0.5); });
  it("a signature on another row does not narrow it", () => { expect(signatureTextWidth([{ x: 0.5, y: 0.82 }, { x: 0.52, y: 0.5 }], 0)).toBe(0.5); });
});

import { keepSavedSignatures } from "./certificate-template";

describe("only saved signatures sign a certificate", () => {
  const saved = [{ name: "Amar Singh", title: "President", imageUrl: "asset:a.png" }, { name: "Vidya Parihar", title: "Secretary", imageUrl: null }];
  const sig = (name: string, x = 0.5) => ({ name, title: "Speaker", imageUrl: null, x, y: 0.82 });

  it("removes names that are not saved in Settings", () => {
    const r = keepSavedSignatures([sig("Prof. Goswami", 0.22), sig("amar singh ", 0.5), sig("Prof. Mitra", 0.78)], saved);
    expect(r.removed).toBe(2);
    expect(r.signatures.map((s) => s.name)).toEqual(["amar singh "]);
    expect(r.signatures[0]?.x).toBe(0.5);
  });

  it("uses the saved signatures when every old name is removed", () => {
    const r = keepSavedSignatures([sig("Prof. Goswami"), sig("Prof. Mitra")], saved);
    expect(r.signatures.map((s) => s.name)).toEqual(["Amar Singh", "Vidya Parihar"]);
    expect(r.signatures.map((s) => s.x)).toEqual([0.3, 0.7]);
  });

  it("leaves a certificate untouched when all its names are saved", () => {
    const own = [sig("Vidya Parihar", 0.41)];
    const r = keepSavedSignatures(own, saved);
    expect(r.removed).toBe(0);
    expect(r.signatures).toBe(own);
  });
});

import { layoutSchema, signatureScale } from "./certificate-template";

describe("signature size", () => {
  it("an older design without a size prints at normal size", () => { expect(signatureScale({})).toBe(1); });
  it("stays between 60% and 150%", () => { expect(signatureScale({ scale: 0.2 })).toBe(0.6); expect(signatureScale({ scale: 3 })).toBe(1.5); expect(signatureScale({ scale: 1.2 })).toBe(1.2); });
  it("the chosen size is kept when the design is saved", () => {
    const sig = { name: "Amar Singh", title: "President", imageUrl: null, x: 0.5, y: 0.82, scale: 1.3 };
    expect(layoutSchema.shape.signatures.parse([sig])[0]?.scale).toBe(1.3);
  });
});
