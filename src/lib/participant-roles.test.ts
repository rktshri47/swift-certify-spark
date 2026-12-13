import { describe, expect, it } from "vitest";
import { certificatePersonalEnabled, roleCitation } from "./participant-roles";

describe("personal certificate details", () => {
  it("keeps older saved designs unchanged", () => {
    expect(certificatePersonalEnabled({ layout: {} })).toBe(false);
  });
  it("enables newly provided guardian details without a saved design", () => {
    expect(certificatePersonalEnabled(null, true)).toBe(true);
    expect(certificatePersonalEnabled(null)).toBe(false);
  });
  it("honours the organizer's choice", () => {
    expect(certificatePersonalEnabled({ layout: { personalDetails: true } })).toBe(true);
    expect(certificatePersonalEnabled({ layout: { personalDetails: false } })).toBe(false);
  });
});

describe("roleCitation", () => {
  it("plain participants keep the organizer's own sentence", () => {
    expect(roleCitation("participant", null, "Expo")).toBeNull();
  });
  it("presenter sentence includes the paper title", () => {
    expect(roleCitation("presenter", "AI in Health", "Expo")).toBe('for presenting the paper titled "AI in Health" in Expo');
  });
  it("winner sentence includes the position", () => {
    expect(roleCitation("winner", "1st Prize in Debate", "Expo")).toBe("for securing 1st Prize in Debate in Expo");
  });
});

describe("roleCitation in Hindi", () => {
  it("presenter sentence keeps paper title as typed", () => {
    expect(roleCitation("presenter", "Solar Cells", "{event}", "hi")).toBe('को {event} में "Solar Cells" शीर्षक शोध-पत्र प्रस्तुत करने हेतु');
  });
  it("plain participant keeps organizer text", () => {
    expect(roleCitation("participant", null, "{event}", "hi")).toBeNull();
  });
});

describe("a joint paper on the certificate", () => {
  it("the presenter's certificate names the co-authors", () => {
    expect(roleCitation("presenter", "AI in Health", "Expo", "en", ["Dr. R.K. Sharma", "Meena Rao"]))
      .toBe('for presenting the paper titled "AI in Health", co-authored with Dr. R.K. Sharma and Meena Rao, in Expo');
  });
  it("a registered co-author gets a co-author certificate", () => {
    expect(roleCitation("co_author", "AI in Health", "Expo", "en", ["Aishika Manu"])).toBe('for co-authoring the paper titled "AI in Health" with Aishika Manu, presented in Expo');
  });
  it("more than three names are shortened so the line fits", () => {
    expect(roleCitation("presenter", "AI in Health", "Expo", "en", ["A One", "B Two", "C Three", "D Four"])).toContain("co-authored with A One, B Two, C Three and others,");
  });
  it("Hindi certificate names the co-authors too", () => {
    expect(roleCitation("presenter", "Solar Cells", "{event}", "hi", ["डॉ. शर्मा"])).toBe('को {event} में डॉ. शर्मा के साथ सह-लिखित "Solar Cells" शीर्षक शोध-पत्र प्रस्तुत करने हेतु');
  });
});
