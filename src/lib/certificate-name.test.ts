import { describe, expect, it } from "vitest";
import { certificateName, nameSettingsFor, parseLayout, sampleLocalName, suggestPreset } from "./certificate-template";

const print = (lang: string, local: string | null = "आरव शर्मा") => {
  const s = nameSettingsFor(lang);
  return certificateName(s.nameMode, "Aarav Sharma", local, s.nameOrder);
};

describe("name follows the chosen certificate language", () => {
  it("English certificate prints the English name only", () => {
    expect(print("en")).toBe("Aarav Sharma");
  });
  it("Hindi certificate prints the Hindi name only", () => {
    expect(print("hi")).toBe("आरव शर्मा");
  });
  it("Hindi + English prints the Hindi name first", () => {
    expect(print("hi+en")).toBe("आरव शर्मा · Aarav Sharma");
  });
  it("English + Hindi prints the English name first", () => {
    expect(print("en+hi")).toBe("Aarav Sharma · आरव शर्मा");
  });
  it("falls back to the English name when the local name is missing", () => {
    expect(print("hi", null)).toBe("Aarav Sharma");
    expect(print("hi+en", "  ")).toBe("Aarav Sharma");
  });
  it("remembers which language the name is written in", () => {
    expect(nameSettingsFor("bn+en").nameLanguage).toBe("bn");
  });
  it("designs saved before this rule keep English first", () => {
    const old = parseLayout({ name: { x: 0.5, y: 0.5, size: 58, color: "#000000" }, secondary: { x: 0.5, y: 0.6, size: 28, color: "#000000", text: "" }, qr: { x: 0.8, y: 0.8, size: 0.1 }, signatures: [], nameMode: "bilingual", certLanguage: "hi+en" });
    expect(certificateName(old.nameMode, "Aarav Sharma", "आरव शर्मा", old.nameOrder)).toBe("Aarav Sharma · आरव शर्मा");
  });
  it("sample name is shown in the certificate's own script", () => {
    expect(sampleLocalName("bn")).toBe("আরভ শর্মা");
    expect(sampleLocalName("fr")).toBeNull();
  });
});

describe("ready look for a new certificate", () => {
  it("picks a look from the event name", () => {
    expect(suggestPreset("National Webinar on AI")).toBe("global-silver");
    expect(suggestPreset("Annual Convocation 2026")).toBe("royal-gold");
    expect(suggestPreset("Inter-College Sports Tournament")).toBe("modern-minimal");
    expect(suggestPreset("National Seminar on Hindi Literature")).toBe("university-crest");
  });
});
