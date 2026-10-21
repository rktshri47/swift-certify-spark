import { describe, expect, it } from "vitest";
import { canInviteTeam, inviteState } from "./team-rules";

describe("team invites", () => {
  it("only Institutional Pro and Enterprise can invite", () => {
    expect(canInviteTeam("institutional_pro")).toBe(true);
    expect(canInviteTeam("enterprise")).toBe(true);
    expect(canInviteTeam("free_community")).toBe(false);
    expect(canInviteTeam("pay_per_event")).toBe(false);
  });
  it("platform SuperAdmin can invite on any plan", () => {
    expect(canInviteTeam("free_community", true)).toBe(true);
  });
  it("expired invitation is not usable", () => {
    expect(inviteState({ accepted_at: null, revoked_at: null, expires_at: "2020-01-01" })).toBe("expired");
    expect(inviteState({ accepted_at: null, revoked_at: null, expires_at: "2999-01-01" })).toBe("pending");
  });
});
