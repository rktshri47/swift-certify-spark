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
