import { describe, expect, it } from "vitest";
import { checkPageUrl, htmlToText, intakeSummary, normalizeIntake } from "./event-intake";

describe("event intake", () => {
  it("keeps only rupee fees that are clearly stated", () => {
    const e = normalizeIntake({ fees: { tiers: [{ name: "Faculty", fee: 1000, earlyFee: 500 }, { name: "Students", fee: "₹500/-", earlyFee: 900 }, { name: "Foreign", fee: 0 }, { name: "Odd", fee: "USD 15" }], earlyBirdUntil: "2026-12-10" } });
    expect(e.feeTiers).toEqual([{ name: "Faculty", fee: 1000, earlyFee: 500 }, { name: "Students", fee: 500, earlyFee: null }]);
    expect(e.earlyBirdUntil).toBe("2026-12-10");
  });
  it("stays free with papers off when the source says nothing", () => {
    const e = normalizeIntake({ title: "Annual Day", papers: null });
    expect(e.feeTiers).toEqual([]); expect(e.papers).toBeNull(); expect(e.hasAwards).toBe(false); expect(e.committee).toEqual([]);
  });
  it("reads committees, paper themes and limits", () => {
    const e = normalizeIntake({ committee: [{ group: "Patron", names: ["Prof. A", "Dr. B"] }, { group: "Empty", names: [] }], papers: { tracks: ["AI in Health", ""], deadline: "2027-01-05", wordLimit: 4000 }, startDate: "2027-01-22T10:00", endDate: "2027-01-21T17:00" });
    expect(e.committee).toEqual([{ group: "Patron", names: "Prof. A\nDr. B" }]);
    expect(e.papers).toEqual({ tracks: ["AI in Health"], deadline: "2027-01-05", wordLimit: 1000 });
    expect(e.endDate).toBe("");
    expect(intakeSummary(e)).toEqual(["Dates", "2 committee names", "1 paper theme", "Abstract last date"]);
  });
  it("ignores junk from the AI", () => {
    const e = normalizeIntake("not an object");
    expect(e.title).toBe(""); expect(e.speakers).toEqual([]); expect(intakeSummary(e)).toEqual([]);
  });
  it("accepts public pages and refuses private addresses", () => {
    expect(checkPageUrl("patnawomenscollege.in/ICRTAISTS2027/#fees")).toEqual({ ok: true, url: "https://patnawomenscollege.in/ICRTAISTS2027/" });
    for (const u of ["http://localhost:3000", "http://127.0.0.1/x", "http://192.168.1.5", "http://[::1]/", "ftp://a.com/x", "http://intranet/x", "https://user:pw@a.com", "http://db.internal/"]) expect(checkPageUrl(u).ok).toBe(false);
  });
  it("turns a page into text and keeps inline page data without embedded files", () => {
    const t = htmlToText(`<html><head><style>.a{color:red}</style><title>Seminar</title></head><body><h1>IKS &amp; NEP</h1><p>Fee&nbsp;&#8377;500</p><script src="x.js"></script><script>const fees=[{cat:"Research Scholars", amt:800, img:"data:image/png;base64,${"A".repeat(500)}"}]</script></body></html>`);
    expect(t).toContain("IKS & NEP"); expect(t).toContain("Fee ₹500"); expect(t).toContain("Research Scholars"); expect(t).not.toContain("AAAA"); expect(t).not.toContain("color:red");
  });
});
