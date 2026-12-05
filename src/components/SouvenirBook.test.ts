import { describe, expect, it } from "vitest";
import { fitScale } from "./SouvenirBook";

describe("souvenir preview fit", () => {
  it("shrinks an A4 page to a 397px phone screen", () => expect(fitScale(397)).toBeCloseTo(0.5, 2));
  it("never enlarges past actual size on wide screens", () => expect(fitScale(1200)).toBe(1));
});
