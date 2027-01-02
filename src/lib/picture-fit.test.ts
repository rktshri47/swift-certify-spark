import { describe, expect, it } from "vitest";
import { coverRect, coverStyle, pictureTooSmall, pictureWarning } from "./picture-fit";
import { defaultLayout, parseLayout } from "./certificate-template";

const pages = [{ width: 3508, height: 2480 }, { width: 2480, height: 3508 }];

describe("pictures fill a page without stretching", () => {
  it("keeps a circle a circle and leaves no gap, on both page shapes", () => {
    for (const page of pages) for (const pic of [{ width: 1000, height: 1000 }, { width: 1600, height: 900 }, { width: 700, height: 1500 }]) for (const fit of [{ x: 0, y: 1, zoom: 1 }, { x: 0.5, y: 0.5, zoom: 2.2 }]) {
      const r = coverRect(pic, page, fit);
      expect(r.width / pic.width).toBeCloseTo(r.height / pic.height, 6);
      expect(r.x).toBeLessThanOrEqual(0.001); expect(r.y).toBeLessThanOrEqual(0.001);
      expect(r.x + r.width).toBeGreaterThanOrEqual(page.width - 0.001); expect(r.y + r.height).toBeGreaterThanOrEqual(page.height - 0.001);
    }
  });
  it("leaves designs saved earlier as they are", () => {
    expect(parseLayout(defaultLayout).backgroundFit).toBeUndefined();
  });
  it("ignores a missing or broken saved position", () => {
    expect(coverStyle(undefined)).toBeUndefined();
    expect(coverStyle({ x: 4, y: 0, zoom: 1 })).toBeUndefined();
    expect(coverStyle({ x: 0.25, y: 0, zoom: 2 })).toEqual({ objectPosition: "25% 0%", transform: "scale(2)", transformOrigin: "25% 0%" });
  });
  it("warns only when too few pixels are in view", () => {
    expect(pictureTooSmall({ width: 1344, height: 768 }, 16 / 9, 1200)).toBe(false);
    expect(pictureTooSmall({ width: 800, height: 450 }, 16 / 9, 1200)).toBe(true);
    expect(pictureTooSmall({ width: 1344, height: 768 }, 16 / 9, 1200, { x: 0.5, y: 0.5, zoom: 2 })).toBe(true);
  });
  it("tells a small picture from a good one that is zoomed in too far", () => {
    const zoom = { x: 0.5, y: 0.5, zoom: 2 };
    expect(pictureWarning({ width: 1344, height: 768 }, 16 / 9, 1200)).toBeNull();
    expect(pictureWarning({ width: 1344, height: 768 }, 16 / 9, 1200, zoom)).toBe("zoomed");
    expect(pictureWarning({ width: 800, height: 450 }, 16 / 9, 1200, zoom)).toBe("small"); expect(pictureWarning({ width: 800, height: 450 }, 16 / 9, 1200)).toBe("small");
  });
});
