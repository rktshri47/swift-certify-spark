// Server-only group reads shared by registration, My account and the organizer's People list.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;
export const GROUP_TOKEN = /^[a-f0-9]{32}$/;

/** The group an invite link belongs to, only for this event and only while the event allows groups. */
export async function invitedGroupId(db: Db, token: string | undefined, eventId: string): Promise<string | null> {
  if (!token || !GROUP_TOKEN.test(token)) return null;
  const { data } = await db.from("event_groups").select("id,events!inner(groups_enabled)").eq("invite_token", token).eq("event_id", eventId).maybeSingle();
  return data?.events.groups_enabled ? data.id : null;
}

export type GroupMember = { id: string; name: string; lead: boolean };
export type GroupWithMembers = { id: string; name: string; code: string; token: string; leadId: string | null; members: GroupMember[] };

/** Groups with their members (names only), first joined first. */
export async function groupsWithMembers(db: Db, by: { ids: string[] } | { eventId: string }): Promise<GroupWithMembers[]> {
  if ("ids" in by && !by.ids.length) return [];
  const list = db.from("event_groups").select("id,name,group_code,invite_token,lead_participant_id").order("name").limit(1000);
  const { data: groups, error } = await ("ids" in by ? list.in("id", by.ids) : list.eq("event_id", by.eventId));
  if (error) throw new Error("Groups could not be loaded.");
  const out = groups.map((g) => ({ id: g.id, name: g.name, code: g.group_code, token: g.invite_token, leadId: g.lead_participant_id, members: [] as GroupMember[] }));
  if (!out.length) return out;
  const byId = new Map(out.map((g) => [g.id, g]));
  for (let from = 0; ;) {
    const page = db.from("participants").select("id,name_english,group_id").order("group_joined_at").order("id").range(from, from + 999);
    const { data, error: failed } = await ("ids" in by ? page.in("group_id", by.ids) : page.eq("event_id", by.eventId).not("group_id", "is", null));
    if (failed) throw new Error("Group members could not be loaded.");
    for (const p of data) { const g = p.group_id ? byId.get(p.group_id) : undefined; if (g) g.members.push({ id: p.id, name: p.name_english, lead: p.id === g.leadId }); }
    if (!data.length) return out;
    from += data.length;
  }
}
