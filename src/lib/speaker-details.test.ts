import { describe, expect, it } from "vitest";
import { linkedinUrl, speakerDetails } from "./speaker-details";
import { speakerGap } from "./event-rows";

describe("speaker details", () => {
  it("accepts only secure LinkedIn links", () => {
    expect(linkedinUrl(" https://www.linkedin.com/in/asha ")).toBe("https://www.linkedin.com/in/asha");
    expect(linkedinUrl("https://in.linkedin.com/in/asha")).toBeTruthy();
    for (const bad of ["http://linkedin.com/in/a", "linkedin.com/in/a", "https://linkedin.com", "https://evil.com/linkedin.com/in/a", "https://notlinkedin.com/in/a", "https://linkedin.com.evil.com/in/a", "https://linkedin.com@evil.com/in/a", "javascript:alert(1)", null, 5]) expect(linkedinUrl(bad)).toBeNull();
  });
  it("keeps old speakers as they are and drops empty boxes", () => {
    expect(speakerDetails({})).toEqual({});
    expect(speakerDetails({ organization: " ", bio: "", linkedin: "x", session: " AI in farming " })).toEqual({ session: "AI in farming" });
  });
  it("points to a wrong link or a missing name before saving", () => {
    expect(speakerGap({ name: "Asha", role: "", linkedin: "http://linkedin.com/in/a" })).toContain("https://");
    expect(speakerGap({ name: "", role: "", organization: "IIT" })).toContain("name");
    expect(speakerGap({ name: "Asha", role: "", linkedin: "" })).toBeNull();
  });
});
