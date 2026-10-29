import { describe, expect, it } from "vitest";
import { buildCertificateText, DEFAULT_INCLUDE } from "./certificate-content";

const info = { title: "Expo", organizationName: "Org", startDate: "2026-11-15T05:00:00Z", endDate: "2026-11-18T05:00:00Z", venueName: "Delhi", partnerNames: ["A", "B"] };

describe("buildCertificateText", () => {
  it("includes date range and venue when ticked", () => {
    expect(buildCertificateText(info, DEFAULT_INCLUDE).body).toBe("for participating in {event}\nheld on 15 November 2026 to 18 November 2026 at Delhi");
  });
  it("drops date and venue when unticked", () => {
    expect(buildCertificateText(info, { ...DEFAULT_INCLUDE, date: false, venue: false }).body).toBe("for participating in {event}");
  });
  it("subtitle lists partners only when ticked", () => {
    expect(buildCertificateText(info, DEFAULT_INCLUDE).subtitle).toBe("{organization} · In association with A, B");
    expect(buildCertificateText(info, { ...DEFAULT_INCLUDE, partners: false }).subtitle).toBe("{organization}");
  });
});

describe("certificate language", () => {
  it("Hindi title, sentence and date", () => {
    const t = buildCertificateText(info, DEFAULT_INCLUDE, "hi");
    expect(t.heading).toBe("सहभागिता प्रमाण-पत्र");
    expect(t.body).toBe("को {event} में सक्रिय सहभागिता हेतु यह प्रमाण-पत्र प्रदान किया जाता है\nदिनांक 15 नवंबर 2026 से 18 नवंबर 2026 तक स्थान: Delhi");
  });
  it("bilingual puts Hindi first, then English", () => {
    const t = buildCertificateText(info, { ...DEFAULT_INCLUDE, date: false, venue: false }, "hi+en");
    expect(t.heading).toBe("सहभागिता प्रमाण-पत्र · Certificate of Participation");
    expect(t.body).toBe("को {event} में सक्रिय सहभागिता हेतु यह प्रमाण-पत्र प्रदान किया जाता है\nfor participating in {event}");
  });
  it("unknown language falls back to English", () => {
    expect(buildCertificateText(info, DEFAULT_INCLUDE, "ta").heading).toBe("Certificate of Participation");
  });
});
