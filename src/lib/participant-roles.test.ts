import { describe, expect, it } from "vitest";
import { roleCitation } from "./participant-roles";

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
