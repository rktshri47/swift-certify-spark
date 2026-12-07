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
