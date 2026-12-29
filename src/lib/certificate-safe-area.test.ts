import { describe, expect, it } from "vitest";
import { defaultQr, isQrInside, qrInside, safeArea } from "./certificate-safe-area";
import { defaultLayout, parseLayout, PRESET_THEMES, signatureSpread, signatureTextWidth } from "./certificate-template";

describe("keeping the QR and ID inside the frame", () => {
  const pages = ["landscape", "portrait"] as const;
  it("gives a place inside the frame on every ready design, both ways round", () => {
    for (const p of PRESET_THEMES) for (const page of pages) {
      const ref = `preset:${p.id}`, area = safeArea(ref, page), ratio = page === "landscape" ? 1754 / 1240 : 1240 / 1754;
      const q = qrInside(defaultLayout.qr, ref, page, true);
      expect(q.x + q.size / 2).toBeLessThanOrEqual(area.right + 0.001);
      expect(q.y + (q.size * ratio) / 2).toBeLessThan(area.bottom);
      expect(q.size).toBe(defaultLayout.qr.size);
      expect(isQrInside(q, ref, page, true)).toBe(true);
    }
  });
  it("moves the default QR off the box line of the tall navy design", () => {
    expect(isQrInside(defaultLayout.qr, "preset:corporate-navy", "portrait", false)).toBe(false);
    expect(qrInside(defaultLayout.qr, "preset:corporate-navy", "portrait", false).x).toBeLessThan(defaultLayout.qr.x);
  });
  it("leaves a QR that is already inside where it is", () => {
    expect(qrInside(defaultLayout.qr, "preset:royal-gold", "landscape", true)).toEqual(defaultLayout.qr);
  });
  it("keeps the QR of a new design off three signatures", () => {
    const sigs = [0, 1, 2].map((i) => ({ x: signatureSpread(3, i), y: 0.82 }));
    const right = sigs[2]!.x + signatureTextWidth(sigs, 2) / 2;
    for (const p of PRESET_THEMES) {
      const wide = defaultQr(defaultLayout.qr, `preset:${p.id}`, "landscape"), tall = defaultQr(defaultLayout.qr, `preset:${p.id}`, "portrait");
      expect(wide.x - wide.size / 2).toBeGreaterThan(right);
      expect(tall.y - (tall.size * 1240) / 1754 / 2).toBeGreaterThan(0.82 + 50 / 1754); // below the name and the first line of the title
    }
  });
  it("does not change a design saved earlier", () => {
    expect(defaultLayout.footer).toBeUndefined();
    expect(parseLayout({ ...defaultLayout }).footer).toBeUndefined();
    expect(parseLayout({ ...defaultLayout, footer: "inside" }).footer).toBe("inside");
  });
});
