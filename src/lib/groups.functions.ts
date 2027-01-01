import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanGroupName, groupMessage, groupsLocked } from "./groups";
import { requireVerifiedStaff } from "./staff-data.functions";

const groupName = z.string().max(200).transform(cleanGroupName).refine((n) => n.length >= 2 && n.length <= 60, "Please write a group name of 2 to 60 letters.");
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
type Admin = Awaited<ReturnType<typeof admin>>;
const claimEmail = (claims: Record<string, unknown>) => (typeof claims["email"] === "string" ? claims["email"].toLowerCase() : "");

/** What anyone with the link may see: the event, the group's name and the places left. Never who is in it. */
export const getGroupInvite = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ token: z.string().max(100) }).parse(i))
  .handler(async ({ data }) => {
    const { GROUP_TOKEN } = await import("./groups.server");
    if (!GROUP_TOKEN.test(data.token)) return null;
    const { isEventOver } = await import("./event-dates");
    const db = await admin();
    const { data: g } = await db.from("event_groups").select("id,name,group_code,event_id,events!inner(title,slug,start_date,end_date,is_published,is_registration_open,is_completed,is_paid,groups_enabled,group_max_size,group_lock_at,organizations!inner(name))").eq("invite_token", data.token).maybeSingle();
    if (!g || !g.events.is_published || !g.events.groups_enabled) return null;
    const { count } = await db.from("participants").select("id", { count: "exact", head: true }).eq("group_id", g.id);
    const e = g.events;
    return {
      eventId: g.event_id, eventTitle: e.title, eventSlug: e.slug, organizationName: e.organizations.name, startDate: e.start_date, endDate: e.end_date,
      groupName: g.name, groupCode: g.group_code, placesLeft: Math.max(0, e.group_max_size - (count ?? 0)), isPaid: e.is_paid,
      registrationOpen: e.is_registration_open && !e.is_completed && !isEventOver(e.start_date, e.end_date),
      closed: groupsLocked({ lockAt: e.group_lock_at, completed: e.is_completed, issued: false }),
    };
  });

/** The signed-in visitor's own registrations in the event this link belongs to (one email can hold more than one). */
export const getMyGroupInvite = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ token: z.string().regex(/^[a-f0-9]{32}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims); const db = await admin();
    const { data: g } = await db.from("event_groups").select("id,event_id,events!inner(is_published,groups_enabled,group_switch_allowed)").eq("invite_token", data.token).maybeSingle();
    if (!email || !g || !g.events.is_published || !g.events.groups_enabled) return { people: [] };
    const { data: rows, error } = await db.from("participants").select("id,certificate_id,name_english,email,payment_status,group_id,wanted_group_id,group:event_groups!participants_group_id_fkey(name)")
      .eq("event_id", g.event_id).ilike("email", email.replace(/[%_\\]/g, "\\$&")).order("created_at").limit(20);
    if (error) throw new Error("Your registration could not be checked.");
    return { people: rows.filter((p) => (p.email ?? "").toLowerCase() === email).map((p) => ({
      participantId: p.id, registrationId: p.certificate_id, name: p.name_english, feePending: p.payment_status === "pending",
      inThisGroup: p.group_id === g.id, waiting: p.wanted_group_id === g.id, otherGroup: p.group_id && p.group_id !== g.id ? p.group?.name ?? null : null, canSwitch: g.events.group_switch_allowed,
    })) };
  });

/** The registration, when it belongs to the signed-in person and its event is public. */
async function mine(db: Admin, participantId: string, claims: Record<string, unknown>) {
  const email = claimEmail(claims);
  const { data: p } = await db.from("participants").select("id,email,event_id,group_id,certificate_issued_at,events!inner(organization_id,is_published,is_completed,groups_enabled,group_lock_at)").eq("id", participantId).maybeSingle();
  return p && email && (p.email ?? "").toLowerCase() === email && p.events.is_published ? p : null;
}
const gone = { ok: false as const, message: "Registration not found." };
type Owned = NonNullable<Awaited<ReturnType<typeof mine>>>;
const log = (db: Admin, p: Pick<Owned, "id" | "event_id" | "events">, userId: string, action: string, metadata: Record<string, string | null> = {}) =>
  db.from("audit_logs").insert({ action, event_id: p.event_id, organization_id: p.events.organization_id, performed_by: userId, metadata: { participantId: p.id, ...metadata } });

const person = z.object({ participantId: z.string().uuid() });

/** Joins through an invite link. With an unpaid fee the place is only remembered; paying then joins automatically. */
export const joinGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => person.extend({ token: z.string().regex(/^[a-f0-9]{32}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin(); const p = await mine(db, data.participantId, context.claims);
    if (!p) return { ...gone, status: "not_found" };
    const { invitedGroupId } = await import("./groups.server");
    const group = await invitedGroupId(db, data.token, p.event_id);
    if (!group) return { ok: false as const, status: "not_found", message: groupMessage("not_found") };
    const { data: status, error } = await db.rpc("join_event_group", { _participant: p.id, _group: group });
    if (error) { console.error("group join failed", error); return { ok: false as const, status: "failed", message: groupMessage(null) }; }
    if (status !== "joined") return { ok: false as const, status, message: groupMessage(status) };
    await log(db, p, context.userId, "group_joined", { groupId: group });
    return { ok: true as const };
  });

/** Starts a group with this person as lead. Without a name it is called after them. */
export const createMyGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => person.extend({ name: groupName.nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin(); const p = await mine(db, data.participantId, context.claims); if (!p) return gone;
    const { data: r, error } = await db.rpc("create_event_group", { _participant: p.id, ...(data.name ? { _name: data.name } : {}) });
    const status = (r as { status?: string } | null)?.status;
    if (error || status !== "created") { if (error) console.error("group create failed", error); return { ok: false as const, message: groupMessage(status) }; }
    await log(db, p, context.userId, "group_created");
    return { ok: true as const };
  });

export const leaveMyGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => person.parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin(); const p = await mine(db, data.participantId, context.claims); if (!p) return gone;
    const { data: status, error } = await db.rpc("leave_event_group", { _participant: p.id });
    if (error || status !== "left") return { ok: false as const, message: groupMessage(status) };
    await log(db, p, context.userId, "group_left", { groupId: p.group_id });
    return { ok: true as const };
  });

/** Name and link belong to the lead, and only while groups may still change. */
async function leadChange(db: Admin, participantId: string, claims: Record<string, unknown>) {
  const p = await mine(db, participantId, claims); if (!p) return gone;
  if (!p.events.groups_enabled) return { ok: false as const, message: groupMessage("off") };
  if (groupsLocked({ lockAt: p.events.group_lock_at, completed: p.events.is_completed, issued: !!p.certificate_issued_at })) return { ok: false as const, message: groupMessage("locked") };
  return p.group_id ? { ok: true as const, p, groupId: p.group_id } : { ok: false as const, message: groupMessage("not_found") };
}

export const renameMyGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => person.extend({ name: groupName }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin(); const c = await leadChange(db, data.participantId, context.claims); if (!c.ok) return c;
    const { data: issued } = await db.from("participants").select("id").eq("group_id", c.groupId).not("certificate_issued_at", "is", null).limit(1);
    if (issued?.length) return { ok: false as const, message: groupMessage("locked") };
    const upd = await db.from("event_groups").update({ name: data.name }).eq("id", c.groupId).eq("lead_participant_id", c.p.id).select("id");
    if (upd.error) return { ok: false as const, message: groupMessage(upd.error.code === "23505" ? "name_taken" : null) };
    if (!upd.data.length) return { ok: false as const, message: "Only the group lead can change the name." };
    await log(db, c.p, context.userId, "group_renamed", { groupId: c.groupId, name: data.name });
    return { ok: true as const };
  });

/** The old link stops working at once. */
export const resetMyGroupLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => person.parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin(); const c = await leadChange(db, data.participantId, context.claims); if (!c.ok) return c;
    const upd = await db.from("event_groups").update({ invite_token: crypto.randomUUID().replace(/-/g, "") }).eq("id", c.groupId).eq("lead_participant_id", c.p.id).select("id");
    if (upd.error) return { ok: false as const, message: groupMessage(null) };
    if (!upd.data.length) return { ok: false as const, message: "Only the group lead can change the link." };
    await log(db, c.p, context.userId, "group_link_reset", { groupId: c.groupId });
    return { ok: true as const };
  });

/** Organizer side: admins and event managers of the event's organization. */
async function requireGroupManager(context: Parameters<typeof requireVerifiedStaff>[0], eventId: string) {
  const access = await requireVerifiedStaff(context);
  const { data: event } = await access.supabaseAdmin.from("events").select("id,organization_id,group_max_size").eq("id", eventId).maybeSingle();
  const ok = event && access.roles.some((r) => r.role === "platform_admin" || (r.organization_id === event.organization_id && (r.role === "org_admin" || r.role === "event_manager")));
  if (!ok) throw new Error("You cannot manage groups for this event.");
  return { db: access.supabaseAdmin, event };
}

export const getEventGroups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await requireGroupManager(context, data.eventId);
    const { groupsWithMembers } = await import("./groups.server");
    const groups = await groupsWithMembers(db, { eventId: event.id });
    return { maxSize: event.group_max_size, groups: groups.map((g) => ({ id: g.id, name: g.name, code: g.code, members: g.members })) };
  });

/** Puts a person into a group, starts one for them, or takes them out. Fee, lock date and switching rules do not stop the organizer; the size limit does. */
export const setPersonGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), participantId: z.string().uuid(), to: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("group"), groupId: z.string().uuid() }), z.object({ kind: z.literal("new"), name: groupName.nullable() }), z.object({ kind: z.literal("none") }),
  ]) }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await requireGroupManager(context, data.eventId);
    const { data: p } = await db.from("participants").select("id").eq("id", data.participantId).eq("event_id", event.id).maybeSingle();
    if (!p) return { ok: false as const, message: "This person is not in this event." };
    let status: string | null | undefined; let failed: unknown;
    if (data.to.kind === "group") { const r = await db.rpc("join_event_group", { _participant: p.id, _group: data.to.groupId, _by_staff: true }); status = r.data; failed = r.error; }
    else if (data.to.kind === "none") { const r = await db.rpc("leave_event_group", { _participant: p.id, _by_staff: true }); status = r.data; failed = r.error; }
    else { const r = await db.rpc("create_event_group", { _participant: p.id, _by_staff: true, ...(data.to.name ? { _name: data.to.name } : {}) }); status = (r.data as { status?: string } | null)?.status; failed = r.error; }
    if (failed || !["joined", "left", "created"].includes(status ?? "")) {
      if (failed) console.error("group change failed", failed);
      return { ok: false as const, message: status === "full" ? "This group is full. Raise the limit in Settings or choose another group." : groupMessage(status) };
    }
    await db.from("audit_logs").insert({ action: "group_set_by_staff", event_id: event.id, organization_id: event.organization_id, performed_by: context.userId, metadata: { participantId: p.id, to: data.to } });
    return { ok: true as const };
  });

export const renameEventGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), groupId: z.string().uuid(), name: groupName }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, event } = await requireGroupManager(context, data.eventId);
    const upd = await db.from("event_groups").update({ name: data.name }).eq("id", data.groupId).eq("event_id", event.id).select("id");
    if (upd.error || !upd.data.length) return { ok: false as const, message: groupMessage(upd.error?.code === "23505" ? "name_taken" : upd.error ? null : "not_found") };
    await db.from("audit_logs").insert({ action: "group_renamed", event_id: event.id, organization_id: event.organization_id, performed_by: context.userId, metadata: { groupId: data.groupId, name: data.name } });
    return { ok: true as const };
  });
