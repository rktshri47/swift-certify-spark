import { describe, expect, it } from "vitest";
import { freshCopy, MAX_SUGGESTED_TITLE, nameInText, normalizePlan, planningPrompt, type PlannerBrief } from "./event-planning";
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
describe("event name from the AI", () => {
  const plan = (topic: string, title: string, titleFromBrief: unknown) => normalizePlan({ title, titleFromBrief }, { ...brief, topic }, ["en"]);
  it("keeps a name given in the description exactly as written", () => {
    const r = plan("We are holding TEDxIGDTUW 2027, a day of talks, with a pre-fest before it.", "TEDxIGDTUW 2027", true);
    expect(r.event.title).toBe("TEDxIGDTUW 2027"); expect(r.titleSuggested).toBe(false);
    expect(plan("Our fest is called  Kala   Utsav – 2027", "KALA UTSAV - 2027", true).event.title).toBe("Kala Utsav – 2027");
    expect(plan("हम विज्ञान महोत्सव मना रहे हैं", "विज्ञान महोत्सव", true)).toMatchObject({ titleSuggested: false, event: { title: "विज्ञान महोत्सव" } });
  });
  it("marks a name as a suggestion when the description has none, and keeps it short", () => {
    const r = plan("Two days of talks by students", "Student Voices", false);
    expect(r.event.title).toBe("Student Voices"); expect(r.titleSuggested).toBe(true);
    const long = plan("Talks", "Ideas in Focus: Two-Day Campus Pre-Fest and Proposed TEDx Conference at IGDTUW", false);
    expect(long.event.title).toBe("Ideas in Focus: Two-Day Campus Pre-Fest and Proposed TEDx"); expect(long.event.title.length).toBeLessThanOrEqual(MAX_SUGGESTED_TITLE);
  });
  it("does not believe the AI when it says a made-up name came from the description", () => {
    expect(plan("A TEDx event at our college", "Ideas in Focus", true).titleSuggested).toBe(true);
    expect(plan("A TEDx event at our college", "TEDx event at our college: Ideas in Focus", true).titleSuggested).toBe(true);
    expect(plan("A TEDx event at our college", "TED", true).titleSuggested).toBe(true);
    expect(plan("A TEDx event", "TEDx event", undefined).titleSuggested).toBe(true);
  });
  it("is safe with symbols in a name and asks the AI where the name came from", () => {
    expect(nameInText("C++ (Advanced)?", "Join C++ (Advanced)? now")).toBe("C++ (Advanced)?"); expect(nameInText("***", "***")).toBeNull();
    expect(planningPrompt(brief, ["en"])).toContain('"titleFromBrief"');
  });
});
it("copies structure into a new unpublished editable draft, without old dates", () => {
  const old = { id: "old", title: "Conference", slug: "old", startDate: "2026-01-01", endDate: "2026-01-02", earlyBirdUntil: "2025-12-01", earlyBirdOn: true, earlyFeeInr: 200, isPublished: true, isRegistrationOpen: false, isCompleted: true, schedule: [{ time: "Jan 1, 10:00", title: "Opening" }], feeTiers: [{ name: "Student", fee: 500, earlyFee: 200 }] };
  const copy = freshCopy(old);
  expect(copy.id).toBeNull(); expect(copy.slug).toBe(""); expect(copy.isPublished).toBe(false); expect(copy.isCompleted).toBe(false);
  expect(copy.startDate).toBe(""); expect(copy.schedule).toEqual([{ time: "", title: "Opening" }]);
  expect(copy.feeTiers).toEqual([{ name: "Student", fee: 500, earlyFee: null }]); expect(old.isPublished).toBe(true);
});