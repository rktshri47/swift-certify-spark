import { describe, expect, it } from "vitest";
import { canPreviewEvent } from "./event-preview";

describe("draft page preview", () => {
  it("opens for the team of the organization that owns the event", () => {
    expect(canPreviewEvent(false, ["org-a"], "org-a")).toBe(true);
  });
  it("stays closed for staff of another organization", () => {
    expect(canPreviewEvent(false, ["org-b"], "org-a")).toBe(false);
  });
  it("stays closed for a signed-in person with no team role", () => {
    expect(canPreviewEvent(false, [], "org-a")).toBe(false);
  });
  it("opens for a platform admin", () => {
    expect(canPreviewEvent(true, [], "org-a")).toBe(true);
  });
});
