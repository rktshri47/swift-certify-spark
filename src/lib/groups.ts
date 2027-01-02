/** Rules and wording of optional groups (teams). The database functions join/create/leave_event_group apply the same rules again when something changes. */

export const GROUP_SIZE = { min: 2, max: 50, usual: 4 } as const;
export const clampGroupSize = (n: number) => Math.min(GROUP_SIZE.max, Math.max(GROUP_SIZE.min, Math.floor(Number.isFinite(n) ? n : GROUP_SIZE.usual)));

export type GroupRole = "lead" | "member";
export const GROUP_ROLE_LABEL: Record<GroupRole, string> = { lead: "Lead", member: "Member" };

/** Spaces tidied the way the database compares names, so "Team  Rudra" is stored as "Team Rudra". */
export const cleanGroupName = (name: string) => name.trim().replace(/\s+/g, " ");

/** The last day for group changes, kept as the end of that day in Indian time. */
export const lockDayToIso = (day: string) => (day ? new Date(`${day}T23:59:59+05:30`).toISOString() : null);
export const lockIsoToDay = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10) : "");

/** People can no longer change groups themselves; the organizer still can. */
export function groupsLocked(f: { lockAt: string | null; completed: boolean; issued: boolean }, now: number = Date.now()): boolean {
  return f.completed || f.issued || (f.lockAt !== null && new Date(f.lockAt).getTime() <= now);
}

/** What My account offers: off = nothing, fee = pay first, closed = too late, create = may start a group, mine = already in one. */
export type GroupStep = "off" | "fee" | "closed" | "create" | "mine";
export function groupStep(f: { enabled: boolean; inGroup: boolean; paymentStatus: string | null; lockAt: string | null; completed: boolean; issued: boolean }, now: number = Date.now()): GroupStep {
  if (!f.enabled) return "off";
  if (f.inGroup) return "mine";
  if (groupsLocked(f, now)) return "closed";
  return f.paymentStatus === "pending" ? "fee" : "create";
}

const MESSAGES: Record<string, string> = {
  not_found: "This group is no longer available. Ask for a new link.",
  off: "Groups are not open for this event.",
  locked: "Groups are final now. Please contact the organizer for a change.",
  no_switch: "The organizer does not allow changing groups.",
  full: "This group is full. Choose another group or create your own.",
  fee: "Please pay the fee first. You join the group as soon as it is paid, if a place is still free.",
  has_group: "You are already in a group.",
  name_taken: "This name is already taken in this event. Please choose another name.",
  bad_name: "Please write a group name of 2 to 60 letters.",
};
export const groupMessage = (status: string | null | undefined) => MESSAGES[status ?? ""] ?? "This could not be saved. Please try again.";

export const groupInviteUrl = (origin: string, token: string) => `${origin}/group/${token}`;
export const groupInviteWhatsapp = (g: { name: string; eventTitle: string; url: string }) =>
  `https://wa.me/?text=${encodeURIComponent(`Join my group "${g.name}" for "${g.eventTitle}":\n${g.url}`)}`;
