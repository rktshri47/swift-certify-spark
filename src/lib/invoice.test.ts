import { describe, expect, it } from "vitest";
import { amountInWords, canEditBilling, gstBreakup, isValidGstin } from "./invoice";

describe("tax invoice rules", () => {
  it("₹999 inclusive inside Uttar Pradesh splits into CGST 76.20 + SGST 76.20", () => {
    const b = gstBreakup(999, "Uttar Pradesh");
    expect(b).toMatchObject({ cgst: 76.2, sgst: 76.2, igst: 0, total: 999 });
    expect(b.taxable + b.cgst + b.sgst).toBeCloseTo(999, 2);
  });
  it("₹999 inclusive for another state is IGST 152.39 on 846.61", () => {
    expect(gstBreakup(999, "Delhi")).toMatchObject({ igst: 152.39, taxable: 846.61, cgst: 0 });
  });
  it("unknown buyer state uses CGST + SGST", () => {
    expect(gstBreakup(100, null).interState).toBe(false);
  });
  it("writes amounts in Indian words", () => {
    expect(amountInWords(999)).toBe("Indian Rupees Nine Hundred Ninety Nine Only");
    expect(amountInWords(125000)).toBe("Indian Rupees One Lakh Twenty Five Thousand Only");
  });
  it("billing details lock from the 1st of the next month (IST)", () => {
    const paid = new Date("2026-11-30T10:08:00Z");
    expect(canEditBilling(paid, new Date("2026-11-30T18:00:00Z"))).toBe(true);
    expect(canEditBilling(paid, new Date("2026-11-30T18:31:00Z"))).toBe(false);
  });
  it("checks GSTIN format", () => {
    expect(isValidGstin("09AAUCM1653J1ZW")).toBe(true);
    expect(isValidGstin("09AAUCM1653")).toBe(false);
  });
});
