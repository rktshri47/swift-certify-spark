import { describe, it, expect } from "vitest";
import { canCreateWorkspace } from "./workspace-limits";

describe("workspace limits", () => {
  it("new user may create first workspace", () => expect(canCreateWorkspace([])).toBe(true));
  it("free allows only 1", () => expect(canCreateWorkspace(["free_community"])).toBe(false));
  it("pay-per-event allows only 1", () => expect(canCreateWorkspace(["pay_per_event"])).toBe(false));
  it("pro allows 3", () => {
    expect(canCreateWorkspace(["institutional_pro", "free_community"])).toBe(true);
    expect(canCreateWorkspace(["institutional_pro", "free_community", "free_community"])).toBe(false);
  });
  it("enterprise unlimited", () => expect(canCreateWorkspace(Array(10).fill("enterprise"))).toBe(true));
  it("platform admin exempt", () => expect(canCreateWorkspace(["free_community"], true)).toBe(true));
});
