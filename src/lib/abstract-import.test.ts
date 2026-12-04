import { describe, expect, it } from "vitest";
import { freshPapers, lintPapers, normalizeMobile, paperColumns, paperInviteList } from "./abstract-import";

const ABS = "This study looks at how traditional knowledge systems can work together with modern tools in classrooms.";

describe("papers brought in from a Google Form sheet", () => {
  it("understands Google Form column titles", () => {
    expect(paperColumns(["Timestamp", "Email Address", "Name of the Author", "Name of College / University", "Mobile Number", "Title of the Paper", "Sub-theme", "Abstract (max 300 words)", "Keywords", "Co-author name"]))
      .toEqual({ email: 1, name: 2, affiliation: 3, mobile: 4, title: 5, track: 6, abstract: 7, keywords: 8 });
  });
  it("reads a good row and adds +91 to a 10-digit mobile", () => {
    const [row] = lintPapers([["Title", "Author", "Email", "Mobile", "Institution", "Theme", "Type", "Abstract", "Keywords"],
      ["Indian Knowledge and AI", "Asha Rao", " Asha@Example.com", "98765 43210", "City College", "physics", "Poster", ABS, "AI; NEP 2020"]], ["Physics"]);
    expect(row).toMatchObject({ line: 2, authorEmail: "asha@example.com", authorMobile: "+919876543210", track: "Physics", presentationType: "poster", keywords: ["AI", "NEP 2020"], problems: [] });
  });
  it("leaves out rows with a missing abstract, bad mobile or a repeated email", () => {
    const rows = lintPapers([["Title", "Name", "Email", "Mobile", "Abstract"],
      ["A good title", "One", "a@x.com", "9876543210", ABS], ["Another title", "Two", "a@x.com", "9876543211", ABS], ["Third title", "Three", "c@x.com", "12345", "short"]], []);
    expect(rows.map((r) => r.problems)).toEqual([[], ["same email twice in file"], ["mobile invalid", "abstract missing"]]);
  });
  it("keeps foreign numbers and rejects non-numbers", () => {
    expect(normalizeMobile("+44 7911 123456")).toBe("+447911123456");
    expect(normalizeMobile("abc")).toBe("");
  });
});

describe("one paper per person", () => {
  it("skips people who already have a paper and repeats inside the same batch", () => {
    const rows = [
      { title: "New paper", authorName: "New", authorEmail: "new@x.com", authorMobile: "+919000000001" },
      { title: "Other", authorName: "Old email", authorEmail: "OLD@x.com", authorMobile: "+919000000002" },
      { title: "Other two", authorName: "Old mobile", authorEmail: "m@x.com", authorMobile: "+919999999999" },
      { title: "new paper", authorName: "Same title", authorEmail: "t@x.com", authorMobile: "+919000000003" },
    ];
    const r = freshPapers(rows, [{ author_email: "old@x.com", author_mobile: "+919999999999", title: "Existing" }]);
    expect(r.fresh.map((x) => x.authorName)).toEqual(["New"]);
    expect(r.skippedNames).toEqual(["Old email", "Old mobile", "Same title"]);
  });
});

describe("paper invites", () => {
  it("go only to registered people without a paper, once per real email", () => {
    const list = paperInviteList([
      { name_english: "Has paper", email: "Done@x.com", certificate_id: "CGM-1" },
      { name_english: "Needs one", email: "todo@x.com", certificate_id: "CGM-2" },
      { name_english: "Twice", email: "todo@x.com", certificate_id: "CGM-3" },
      { name_english: "Walk-in", email: "a@spot.cergema.local", certificate_id: "CGM-4" },
      { name_english: "No email", email: null, certificate_id: "CGM-5" },
    ], ["done@x.com"]);
    expect(list).toEqual([{ name: "Needs one", email: "todo@x.com", registrationId: "CGM-2" }]);
  });
});
