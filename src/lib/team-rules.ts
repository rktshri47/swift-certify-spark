/** Which plans may invite a team of coordinators/volunteers. Shared by the Team page and the server. */
export const TEAM_TIERS = ["institutional_pro", "enterprise"] as const;
export const INVITE_ROLES = ["event_manager", "volunteer"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];
export const INVITE_ROLE_LABEL: Record<InviteRole, string> = { event_manager: "Event Coordinator", volunteer: "Gate Volunteer" };
export const INVITE_DAYS = 14;

export function canInviteTeam(tier: string | null | undefined, platformAdmin = false) {
  return platformAdmin || (TEAM_TIERS as readonly string[]).includes(String(tier ?? ""));
}

export function inviteState(i: { accepted_at: string | null; revoked_at: string | null; expires_at: string }, now = Date.now()) {
  if (i.accepted_at) return "accepted" as const;
  if (i.revoked_at) return "revoked" as const;
  if (new Date(i.expires_at).getTime() < now) return "expired" as const;
  return "pending" as const;
}
