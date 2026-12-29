import { describe, expect, it } from "vitest";
import { checkPageUrl, htmlToText, imageKind, intakeImagePicks, intakeSummary, normalizeIntake, pageImages } from "./event-intake";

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
  it("lists page pictures with nearby words and skips icons, embedded and private ones", () => {
    const imgs = pageImages(`<div><img src="/up/dr-rao.jpg" alt="Dr. Rao"><h4>Dr. S. Rao</h4><p>IIT Patna</p></div><img src="data:image/png;base64,AAAA"><img src="a.svg"><img src="tiny.png" width="16"><img src="http://192.168.1.4/x.png"><img data-src="https://cdn.site.org/logo.png" src="data:image/gif;base64,R0">`, "https://college.edu/seminar/");
    expect(imgs.map((i) => i.url)).toEqual(["https://college.edu/up/dr-rao.jpg", "https://cdn.site.org/logo.png"]);
    expect(imgs[0]?.hint).toContain("Dr. S. Rao IIT Patna");
  });
  it("picks up pictures embedded in the page, also those kept under a name in page data", () => {
    const d = (c: string) => `data:image/jpeg;base64,${c.repeat(3000)}`;
    const imgs = pageImages(`<img class="logo" src="${d("A")}"><p>Patna Women's College</p><img src="\${IMG[f]}"><img src="data:image/png;base64,AAAA"><script>const IMG={"mozammil":"${d("B")}","tiny":"data:image/png;base64,AA"}</script>`, "https://college.edu/");
    expect(imgs.map((i) => i.url)).toEqual([d("A"), d("B")]);
    expect(imgs[0]?.hint).toContain("Patna Women's College"); expect(imgs[0]?.hint).not.toContain("AAAA");
    expect(imgs[1]?.hint).toBe('name in page data="mozammil"');
  });
  it("keeps a picture only when it is matched to exactly one name", () => {
    const picks = intakeImagePicks({ speakers: [{ name: "Dr. Rao", image: 1 }, { name: "Dr. Sen", image: 2 }, { name: "Dr. Roy", image: 2 }, { name: "Dr. Das", image: 9 }, { name: "Dr. Jha", image: null }], partners: [{ name: "ICSSR", image: 3 }], logoImage: 4 }, 4);
    expect(picks).toEqual({ speakers: { "Dr. Rao": 0 }, partners: { ICSSR: 2 }, logo: 3 });
  });
  it("accepts only real PNG, JPG and WebP pictures", () => {
    const b = (...h: number[]) => Uint8Array.from([...h, ...new Array<number>(12).fill(0)]);
    expect(imageKind(b(0x89, 0x50, 0x4e, 0x47))).toBe("image/png");
    expect(imageKind(b(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(imageKind(b(0x3c, 0x68, 0x74, 0x6d))).toBeNull();
  });
});
describe("times read from a page are Indian time", () => {
  it("converts stamps marked Z and leaves unmarked ones", () => {
    const e = normalizeIntake({ startDate: "2027-01-10T10:30:00Z", endDate: "2027-01-10T19:30" });
    expect(e.startDate).toBe("2027-01-10T16:00"); expect(e.endDate).toBe("2027-01-10T19:30");
  });
  it("converts schedule rows that say UTC", () => {
    const e = normalizeIntake({ schedule: [{ time: "10:30 UTC", title: "A" }, { time: "2027-01-10T11:15:00.000Z", title: "B" }, { time: "Day 1, 10:30", title: "C" }] });
    expect(e.schedule.map((s) => s.time)).toEqual(["16:00", "16:45", "Day 1, 10:30"]);
  });
});
