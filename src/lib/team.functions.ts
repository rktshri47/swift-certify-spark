import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedStaff } from "./staff-data.functions";
import { canInviteTeam, INVITE_DAYS, INVITE_ROLE_LABEL, INVITE_ROLES, inviteState, type InviteRole } from "./team-rules";

const mobile = z.string().trim().regex(/^\+?[0-9]{10,15}$/, "Enter a valid mobile number.").transform((m) => (m.startsWith("+") ? m : m.length === 10 ? `+91${m}` : `+${m}`));
const token = z.string().regex(/^[a-f0-9]{48}$/);

async function digest(t: string) {
  const { createHash } = await import("crypto");
  return createHash("sha256").update(t).digest("hex");
}
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

/** Caller must be platform admin or org_admin of this organization. */
async function requireTeamManager(context: Parameters<typeof requireVerifiedStaff>[0], orgId: string) {
  const access = await requireVerifiedStaff(context);
  const platformAdmin = access.roles.some((r) => r.role === "platform_admin");
  const orgAdmin = access.roles.some((r) => r.role === "org_admin" && r.organization_id === orgId);
  if (!platformAdmin && !orgAdmin) throw new Error("Only the organization admin can manage the team.");
  const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(access.supabaseAdmin, orgId);
  const { data: org } = await access.supabaseAdmin.from("organizations").select("id,name,tier").eq("id", orgId).maybeSingle();
  if (!org) throw new Error("Organization not found.");
  return { db: access.supabaseAdmin, org, platformAdmin };
}

/** Any member of the organization may see the team directory; only admins manage it. */
async function requireTeamViewer(context: Parameters<typeof requireVerifiedStaff>[0], orgId: string) {
  const access = await requireVerifiedStaff(context);
  const platformAdmin = access.roles.some((r) => r.role === "platform_admin");
  const orgAdmin = access.roles.some((r) => r.role === "org_admin" && r.organization_id === orgId);
  const member = access.roles.some((r) => r.organization_id === orgId);
  if (!platformAdmin && !member) throw new Error("You are not part of this organization.");
  const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(access.supabaseAdmin, orgId);
  const { data: org } = await access.supabaseAdmin.from("organizations").select("id,name,tier").eq("id", orgId).maybeSingle();
  if (!org) throw new Error("Organization not found.");
  return { db: access.supabaseAdmin, org, platformAdmin, canManage: platformAdmin || orgAdmin };
}

export const getTeam = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ orgId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, org, platformAdmin, canManage } = await requireTeamViewer(context, data.orgId);
    const [{ data: roles }, { data: invites }] = await Promise.all([
      db.from("user_roles").select("id,user_id,role").eq("organization_id", org.id),
      canManage ? db.from("staff_invitations").select("id,email,role,accepted_at,revoked_at,expires_at,created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] as never[] }),
    ]);
    const ids = [...new Set((roles ?? []).map((r) => r.user_id))];
    const { data: contacts } = ids.length ? await db.from("staff_contacts").select("user_id,mobile_number,is_active").in("user_id", ids) : { data: [] };
    const phone = new Map((contacts ?? []).filter((c) => c.is_active).map((c) => [c.user_id, c.mobile_number]));
    const order: Record<string, number> = { org_admin: 0, event_manager: 1, volunteer: 2 };
    const members = (await Promise.all((roles ?? []).map(async (r) => {
      const u = await db.auth.admin.getUserById(r.user_id);
      const meta = (u.data.user?.user_metadata ?? {}) as { full_name?: string; name?: string };
      return { id: r.id, email: u.data.user?.email ?? "Unknown", name: meta.full_name ?? meta.name ?? null, mobile: phone.get(r.user_id) ?? null, role: r.role, isMe: r.user_id === context.userId };
    }))).sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9));
    return {
      org: { id: org.id, name: org.name, tier: org.tier },
      canManage,
      canInvite: canManage && canInviteTeam(org.tier, platformAdmin),
      members,
      invites: (invites ?? []).map((i) => ({ id: i.id, email: i.email, role: i.role, state: inviteState(i), createdAt: i.created_at })).filter((i) => i.state === "pending" || i.state === "expired"),
    };
  });

export const inviteTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ orgId: z.string().uuid(), email: z.string().trim().toLowerCase().email(), role: z.enum(INVITE_ROLES) }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, org, platformAdmin } = await requireTeamManager(context, data.orgId);
    if (!canInviteTeam(org.tier, platformAdmin)) return { ok: false as const, message: "Adding a team is part of the Institutional Pro plan." };
    const { randomBytes } = await import("crypto");
    const t = randomBytes(24).toString("hex");
    // Any earlier pending invite for the same person in this org is replaced.
    await db.from("staff_invitations").update({ revoked_at: new Date().toISOString() }).eq("organization_id", org.id).eq("email", data.email).is("accepted_at", null).is("revoked_at", null);
    const { error } = await db.from("staff_invitations").insert({
      organization_id: org.id, email: data.email, role: data.role, token_digest: await digest(t), invited_by: context.userId,
      expires_at: new Date(Date.now() + INVITE_DAYS * 864e5).toISOString(),
    });
    if (error) return { ok: false as const, message: "The invitation could not be created." };
    const link = `${new URL(getRequest().url).origin}/invite/${t}`;
    const { sendEmail, escapeHtml } = await import("./mail.server");
    const label = INVITE_ROLE_LABEL[data.role as InviteRole];
    const emailed = await sendEmail(data.email, `You're invited to join ${org.name} on CerGeMA`,
      `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Join ${escapeHtml(org.name)}</h1><p>You have been invited as <b>${label}</b> to help run events on CerGeMA.</p><p><a href="${link}" style="display:inline-block;background:#17674f;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">Accept invitation</a></p><p style="color:#555;font-size:13px">If you already use CerGeMA, just sign in. If not, you can create your account in one step. This link works for ${INVITE_DAYS} days.</p></div>`);
    await db.from("audit_logs").insert({ organization_id: org.id, action: "staff_invited", performed_by: context.userId, metadata: { email: data.email, role: data.role } });
    return { ok: true as const, link, emailed, orgName: org.name, roleLabel: label };
  });

export const revokeTeamInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ orgId: z.string().uuid(), inviteId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await requireTeamManager(context, data.orgId);
    await db.from("staff_invitations").update({ revoked_at: new Date().toISOString() }).eq("id", data.inviteId).eq("organization_id", data.orgId);
    return { ok: true as const };
  });

export const removeTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ orgId: z.string().uuid(), roleId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await requireTeamManager(context, data.orgId);
    const { data: row } = await db.from("user_roles").select("id,user_id,role").eq("id", data.roleId).eq("organization_id", data.orgId).maybeSingle();
    if (!row) return { ok: false as const, message: "Team member not found." };
    if (row.user_id === context.userId) return { ok: false as const, message: "You cannot remove yourself." };
    if (row.role === "org_admin") { const { count } = await db.from("user_roles").select("id", { count: "exact", head: true }).eq("organization_id", data.orgId).eq("role", "org_admin"); if ((count ?? 0) <= 1) return { ok: false as const, message: "An organization needs at least one admin." }; }
    if (!(INVITE_ROLES as readonly string[]).includes(row.role)) return { ok: false as const, message: "Only coordinators and volunteers can be removed here." };
    await db.from("user_roles").delete().eq("id", row.id);
    await db.from("audit_logs").insert({ organization_id: data.orgId, action: "staff_removed", performed_by: context.userId, metadata: { user_id: row.user_id, role: row.role } });
    return { ok: true as const };
  });

async function loadInvite(t: string) {
  const db = await admin();
  const { data: inv } = await db.from("staff_invitations").select("id,organization_id,email,role,accepted_at,revoked_at,expires_at,organizations(name)").eq("token_digest", await digest(t)).maybeSingle();
  return { db, inv };
}

async function findUserByEmail(db: Awaited<ReturnType<typeof admin>>, email: string) {
  const r = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  return r.data?.users.find((u) => u.email?.toLowerCase() === email) ?? null;
}

async function grant(db: Awaited<ReturnType<typeof admin>>, inv: { id: string; organization_id: string; role: string }, userId: string, mobileNumber: string) {
  const { data: existing } = await db.from("user_roles").select("id").eq("user_id", userId).eq("organization_id", inv.organization_id).eq("role", inv.role as InviteRole).maybeSingle();
  if (!existing) {
    const { error } = await db.from("user_roles").insert({ user_id: userId, organization_id: inv.organization_id, role: inv.role as InviteRole });
    if (error) throw new Error("Could not add you to the team.");
  }
  const { data: contact } = await db.from("staff_contacts").select("user_id").eq("user_id", userId).maybeSingle();
  if (contact) await db.from("staff_contacts").update({ is_active: true }).eq("user_id", userId);
  else await db.from("staff_contacts").insert({ user_id: userId, mobile_number: mobileNumber, is_active: true });
  await db.from("staff_invitations").update({ accepted_at: new Date().toISOString(), accepted_by: userId }).eq("id", inv.id);
  await db.from("audit_logs").insert({ organization_id: inv.organization_id, action: "staff_invite_accepted", performed_by: userId, metadata: { role: inv.role } });
}

/** Public: anyone holding the link sees who invited them. */
export const getInvitation = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ token }).parse(i))
  .handler(async ({ data }) => {
    const { db, inv } = await loadInvite(data.token);
    if (!inv) return { found: false as const };
    const state = inviteState(inv);
    const hasAccount = state === "pending" ? Boolean(await findUserByEmail(db, inv.email)) : false;
    return { found: true as const, state, email: inv.email, orgName: inv.organizations?.name ?? "Organization", roleLabel: INVITE_ROLE_LABEL[inv.role as InviteRole] ?? inv.role, hasAccount };
  });

/** Signed-in user (existing account) accepts. Email must match the invitation. */
export const acceptInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ token, mobile }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, inv } = await loadInvite(data.token);
    if (!inv || inviteState(inv) !== "pending") return { ok: false as const, message: "This invitation is no longer valid." };
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    if (email !== inv.email) return { ok: false as const, message: `This invitation is for ${inv.email}. Please sign in with that email.` };
    await grant(db, inv, context.userId, data.mobile);
    return { ok: true as const };
  });

/** Public: a new person creates their account and joins in one step. The link itself is the proof. */
export const acceptInvitationNewUser = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ token, mobile, password: z.string().min(6).max(72) }).parse(i))
  .handler(async ({ data }) => {
    const { db, inv } = await loadInvite(data.token);
    if (!inv || inviteState(inv) !== "pending") return { ok: false as const, message: "This invitation is no longer valid." };
    if (await findUserByEmail(db, inv.email)) return { ok: false as const, message: "You already have an account. Please sign in instead." };
    const created = await db.auth.admin.createUser({ email: inv.email, password: data.password, email_confirm: true });
    if (created.error || !created.data.user) return { ok: false as const, message: "Your account could not be created." };
    await grant(db, inv, created.data.user.id, data.mobile);
    return { ok: true as const, email: inv.email };
  });
