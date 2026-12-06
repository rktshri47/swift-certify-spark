import { describe, expect, it } from "vitest";
import { freshCopy, normalizePlan, type PlannerBrief } from "./event-planning";
const brief: PlannerBrief = { organizationId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", topic: "Digital learning", kind: "workshop", format: "in_person", days: 2, city: "Patna", audience: "Teachers", startDate: "", feeNotes: "", acceptPapers: false };
describe("direct AI draft", () => {
  it("leaves unsupplied dates empty", () => {
    const r = normalizePlan({ startDate: "2027-01-01T10:00", endDate: "2027-01-02T17:00" }, brief, ["en"]);
    expect(r.event.startDate).toBe(""); expect(r.event.endDate).toBe("");
  });
  it("uses the supplied start and duration", () => {
    const r = normalizePlan({}, { ...brief, startDate: "2027-01-31" }, ["en"]);
    expect(r.event.startDate).toBe("2027-01-31T10:00"); expect(r.event.endDate).toBe("2027-02-01T17:00");
  });
  it("does not enable fees or papers without organizer input", () => {
    const r = normalizePlan({ fees: { tiers: [{ name: "Student", fee: 500 }] }, papers: { tracks: ["AI"], deadline: "2027-01-01" } }, brief, ["en"]);
    expect(r.event.feeTiers).toEqual([]); expect(r.event.papers).toBeNull();
  });
  it("fills enabled paper themes but leaves deadline to organizer", () => {
    const r = normalizePlan({ papers: { tracks: ["AI"], deadline: "2027-01-01", wordLimit: 400 } }, { ...brief, acceptPapers: true }, ["en"]);
    expect(r.event.papers).toEqual({ tracks: ["AI"], deadline: "", wordLimit: 400 });
  });
  it("retains native-language descriptions without invented names", () => {
    const r = normalizePlan({ descriptions: { hi: "डिजिटल शिक्षा", en: "Digital learning" }, speakers: [{ name: "Invented person" }] }, brief, ["hi", "en"]);
    expect(r.descriptions["hi"]).toBe("डिजिटल शिक्षा"); expect(r.event.speakers).toEqual([]);
  });
});
it("copies structure into a new unpublished editable draft, without old dates", () => {
  const old = { id: "old", title: "Conference", slug: "old", startDate: "2026-01-01", endDate: "2026-01-02", earlyBirdUntil: "2025-12-01", earlyBirdOn: true, earlyFeeInr: 200, isPublished: true, isRegistrationOpen: false, isCompleted: true, schedule: [{ time: "Jan 1, 10:00", title: "Opening" }], feeTiers: [{ name: "Student", fee: 500, earlyFee: 200 }] };
  const copy = freshCopy(old);
  expect(copy.id).toBeNull(); expect(copy.slug).toBe(""); expect(copy.isPublished).toBe(false); expect(copy.isCompleted).toBe(false);
  expect(copy.startDate).toBe(""); expect(copy.schedule).toEqual([{ time: "", title: "Opening" }]);
  expect(copy.feeTiers).toEqual([{ name: "Student", fee: 500, earlyFee: null }]); expect(old.isPublished).toBe(true);
});