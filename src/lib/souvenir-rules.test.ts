import { describe, expect, it } from "vitest";
import { coverKind, dateRange, frontPageCount, hasBackCover, messageFace, suggestDignitaries } from "./souvenir-rules";

describe("souvenir cover choice", () => {
  it("keeps an own cover uploaded before the choice existed", () => expect(coverKind({ coverRef: "asset:a.jpg" })).toBe("own"));
  it("uses the AI picture only when chosen and present", () => {
    expect(coverKind({ coverMode: "art", coverArtRef: "asset:b.jpg", coverRef: "asset:a.jpg" })).toBe("art");
    expect(coverKind({ coverMode: "art", coverArtRef: null })).toBe("designed");
  });
  it("shows the simple cover when chosen even if pictures exist", () => expect(coverKind({ coverMode: "designed", coverRef: "asset:a.jpg", coverArtRef: "asset:b.jpg" })).toBe("designed"));
});

describe("souvenir message page", () => {
  it("prints the signed letter instead of the typed draft", () => expect(messageFace({ kind: "text", imageRef: "asset:l.jpg" })).toBe("letter"));
  it("prints the typed draft until a signed letter arrives", () => expect(messageFace({ kind: "text", imageRef: null })).toBe("text"));
  it("flags an old letter entry with no picture", () => expect(messageFace({ kind: "letterhead", imageRef: null })).toBe("missing"));
});

describe("souvenir page count before contents", () => {
  const base = { messages: [1, 2], committee: [{ names: "A\nB" }] };
  it("counts cover, messages and committee", () => expect(frontPageCount(base)).toBe(4));
  it("adds extra pages placed at the front only when they have a picture", () =>
    expect(frontPageCount({ ...base, inserts: [{ place: "front", imageRef: "asset:x" }, { place: "end", imageRef: "asset:y" }, { place: "front", imageRef: null }] })).toBe(5));
  it("has a back cover only when one is chosen and usable", () => {
    expect(hasBackCover({ ...base, backCover: { mode: "none" } })).toBe(false);
    expect(hasBackCover({ ...base, backCover: { mode: "own", imageRef: null } })).toBe(false);
    expect(hasBackCover({ ...base, backCover: { mode: "designed" } })).toBe(true);
  });
});

describe("souvenir cover dates", () => {
  it("joins days of the same month", () => expect(dateRange("2026-03-15T04:00:00Z", "2026-03-17T10:00:00Z")).toBe("15–17 March 2026"));
  it("shows one date for a one-day event", () => expect(dateRange("2026-03-15T04:00:00Z", "2026-03-15T12:00:00Z")).toBe("15 March 2026"));
  it("spans two months", () => expect(dateRange("2026-03-30T04:00:00Z", "2026-04-02T10:00:00Z")).toBe("30 March – 2 April 2026"));
});

describe("suggested message writers", () => {
  const committee = [{ group: "Patrons", names: "Prof. A. K. Sharma, Vice-Chancellor\nDr. Meera Sinha" }, { group: "Members", names: "Ravi Kumar\nDr. S. Jha, Convener" }];
  const list = suggestDignitaries(committee, [{ name: "Dr. Meera Sinha", role: "Keynote" }, { name: "Prof. John Roy", role: "Keynote speaker", photo: "asset:speakers/o/p.jpg" }], ["A K Sharma"]);
  it("skips people who already have a message", () => expect(list.some((d) => d.name.includes("Sharma"))).toBe(false));
  it("takes senior roles from the team, not ordinary members", () => {
    expect(list.find((d) => d.name === "Dr. Meera Sinha")?.designation).toBe("Patron");
    expect(list.find((d) => d.name === "Dr. S. Jha")?.designation).toBe("Convener");
    expect(list.some((d) => d.name === "Ravi Kumar")).toBe(false);
  });
  it("adds speakers once, with their photo", () => {
    expect(list.filter((d) => d.name === "Dr. Meera Sinha")).toHaveLength(1);
    expect(list.find((d) => d.name === "Prof. John Roy")?.photoRef).toBe("asset:speakers/o/p.jpg");
  });
});
