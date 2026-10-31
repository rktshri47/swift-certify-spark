// Branch (workspace) allowance per plan, as per the SRS: Free/Pay-per-Event = 1, Pro = 3, Enterprise = unlimited.
export type OrgTier = "free_community" | "pay_per_event" | "institutional_pro" | "enterprise";

export const WORKSPACE_LIMITS: Record<OrgTier, number> = {
  free_community: 1,
  pay_per_event: 1,
  institutional_pro: 3,
  enterprise: Infinity,
};

/** Allowance = best plan among the workspaces the user already owns (new users start on Free). */
export function workspaceAllowance(ownedTiers: string[]): number {
  if (ownedTiers.length === 0) return WORKSPACE_LIMITS.free_community;
  return Math.max(...ownedTiers.map((t) => WORKSPACE_LIMITS[t as OrgTier] ?? 1));
}

export function canCreateWorkspace(ownedTiers: string[], isPlatformAdmin = false): boolean {
  if (isPlatformAdmin) return true;
  return ownedTiers.length < workspaceAllowance(ownedTiers);
}
