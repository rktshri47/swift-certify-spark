import { describe, expect, it } from "vitest";
import { aiServiceState } from "./ai-service";

describe("platform-only AI diagnosis", () => {
  it("classifies exhausted platform funding separately from organizer balance", () => {
    expect(aiServiceState(402)).toBe("credits_required");
  });
  it("recognizes SDK funding failures without an HTTP status", () => {
    expect(aiServiceState(undefined, "payment_required")).toBe("credits_required");
  });
  it("requires admin recovery for access failures", () => {
    expect(aiServiceState(403)).toBe("configuration");
  });
  it("treats a transport failure as unavailable, not an empty organizer wallet", () => {
    expect(aiServiceState(undefined)).toBe("unavailable");
  });
});