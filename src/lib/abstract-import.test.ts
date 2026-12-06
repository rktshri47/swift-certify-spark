import { describe, expect, it } from "vitest";
import { lintPapers, normalizeMobile, paperColumns, paperInviteList, registeredAuthor, sheetPaperReader, sortPapers } from "./abstract-import";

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
  it("keeps a row without an abstract as a paper awaiting its file, and reads the file link", () => {
    const [row] = lintPapers([["Title", "Name", "Email", "Mobile", "Upload your abstract"], ["A good title", "One", "a@x.com", "9876543210", "https://drive.google.com/open?id=abc, https://drive.google.com/open?id=def"]], []);
    expect(row).toMatchObject({ abstractText: "", link: "https://drive.google.com/open?id=abc", problems: [] });
  });
  it("leaves out rows with a too-short abstract, bad mobile or a repeated email", () => {
    const rows = lintPapers([["Title", "Name", "Email", "Mobile", "Abstract"],
      ["A good title", "One", "a@x.com", "9876543210", ABS], ["Another title", "Two", "a@x.com", "9876543211", ABS], ["Third title", "Three", "c@x.com", "12345", "short"]], []);
    expect(rows.map((r) => r.problems)).toEqual([[], ["same email twice in file"], ["mobile invalid", "abstract too short"]]);
  });
  it("keeps foreign numbers and rejects non-numbers", () => {
    expect(normalizeMobile("+44 7911 123456")).toBe("+447911123456");
    expect(normalizeMobile("abc")).toBe("");
  });
});

describe("papers the organizer adds", () => {
  const have = [
    { id: "p1", submission_no: "ABS-2026-001AA", author_email: "old@x.com", title: "Existing", abstract_text: ABS },
    { id: "p2", submission_no: "ABS-2026-002BB", author_email: "wait@x.com", title: "Listed from the sheet", abstract_text: "" },
  ];
  it("never refuses a new author because of a shared mobile or a title someone else used", () => {
    const r = sortPapers([{ title: "Existing", authorName: "Scholar", authorEmail: "rkt3@gmail.com", abstractText: ABS }], have);
    expect(r.fresh.map((x) => x.authorName)).toEqual(["Scholar"]);
    expect(r.skipped).toEqual([]);
  });
  it("lets one author bring a second paper, and leaves out only the very same paper with its number", () => {
    const r = sortPapers([
      { title: "A second paper", authorName: "Old", authorEmail: "OLD@x.com", abstractText: ABS },
      { title: "existing", authorName: "Old again", authorEmail: "old@x.com", abstractText: ABS },
    ], have);
    expect(r.fresh.map((x) => x.title)).toEqual(["A second paper"]);
    expect(r.skipped).toEqual([{ name: "Old again", reason: "Old again: this paper is already here (ABS-2026-001AA)." }]);
  });
  it("completes a paper that was waiting for its abstract instead of adding a second one", () => {
    const r = sortPapers([{ title: "Final title", authorName: "Waiting", authorEmail: "wait@x.com", abstractText: ABS }], have);
    expect(r.fill).toEqual([{ id: "p2", row: { title: "Final title", authorName: "Waiting", authorEmail: "wait@x.com", abstractText: ABS } }]);
    expect(r.fresh).toEqual([]);
  });
});

describe("paper details inside a registration sheet", () => {
  const header = ["Timestamp", "Full Name", "Email Address", "Mobile", "Present Address", "Are you presenting a paper?", "Title of the Paper", "Sub-theme", "Mode of presentation", "Upload your abstract (Word/PDF)", "Upload payment receipt"];
  const read = sheetPaperReader(header)!;
  const row = (answer: string, title: string, link = "", mode = "") => ["", "Asha", "a@x.com", "9876543210", "Patna", answer, title, "Physics", mode, link, "https://drive.google.com/receipt"];
  it("lists a presenter with the title, theme, kind and the Drive link of the abstract (not the receipt)", () => {
    expect(read(row("Yes", "Indian Knowledge and AI", "https://drive.google.com/open?id=abc", "Poster"), "Asha"))
      .toEqual({ title: "Indian Knowledge and AI", titleAwaited: false, track: "Physics", presentationType: "poster", abstractText: "", link: "https://drive.google.com/open?id=abc" });
  });
  it("lists someone who said yes without a title, with the title awaited", () => {
    expect(read(row("Yes", ""), "Asha")).toMatchObject({ title: "Title awaited – Asha", titleAwaited: true });
  });
  it("does not make a paper for people who said no or left the paper columns empty", () => {
    expect(read(row("No", "Some old title"), "Asha")).toBeNull();
    expect(read(row("", ""), "Asha")).toBeNull();
    expect(read(row("", "NA"), "Asha")).toBeNull();
  });
  it("ignores sheets that say nothing about papers", () => {
    expect(sheetPaperReader(["Name", "Mobile", "Email", "Title", "Present Address", "Type"])).toBeNull();
  });
});

describe("is the author registered", () => {
  const people = [{ id: "1", email: "A@x.com", mobile_number: "+919000000001", certificate_id: "CGM-1", payment_status: "paid" }, { id: "2", email: "b@x.com", mobile_number: "+919000000002", certificate_id: "CGM-2", payment_status: "pending" }];
  it("matches by email, then by mobile, else reports not registered", () => {
    expect(registeredAuthor({ participantId: null, email: "a@x.com", mobile: "+910000000000" }, people)).toEqual({ registrationId: "CGM-1", paymentStatus: "paid" });
    expect(registeredAuthor({ participantId: null, email: "other@x.com", mobile: "+919000000002" }, people)).toEqual({ registrationId: "CGM-2", paymentStatus: "pending" });
    expect(registeredAuthor({ participantId: null, email: "none@x.com", mobile: "+911111111111" }, people)).toEqual({ registrationId: null, paymentStatus: null });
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
