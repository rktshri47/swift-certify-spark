import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type StaffContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
};

type StaffRoleRow = Database["public"]["Tables"]["user_roles"]["Row"];
type StaffRole = Database["public"]["Enums"]["app_role"];

const assignStaffSchema = z.object({
  email: z.string().email().transform((value) => value.trim().toLowerCase()),
  mobileNumber: z.string().regex(/^\+[1-9]\d{7,14}$/, "Use an international mobile number, for example +919876543210."),
  role: z.enum(["platform_admin", "org_admin", "event_manager", "volunteer"]),
  organizationId: z.string().uuid().nullable(),
});

async function requireVerifiedStaff(context: StaffContext) {
  const [{ data: roles, error: rolesError }, { data: contact, error: contactError }] = await Promise.all([
    context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId),
    context.supabase.from("staff_contacts").select("is_active").eq("user_id", context.userId).maybeSingle(),
  ]);
  if (rolesError || contactError || !contact?.is_active || !roles?.length) throw new Error("Staff access is required.");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  const { data: verification } = await supabaseAdmin
    .from("otp_challenges")
    .select("id")
    .eq("user_id", context.userId)
    .eq("purpose", "staff_auth")
    .not("consumed_at", "is", null)
    .gte("consumed_at", since)
    .limit(1)
    .maybeSingle();
  if (!verification) throw new Error("Staff verification is required.");
  return { roles: roles as Pick<StaffRoleRow, "role" | "organization_id">[], supabaseAdmin };
}

async function getScope(context: StaffContext) {
  const access = await requireVerifiedStaff(context);
  const platformAdmin = access.roles.some((entry) => entry.role === "platform_admin");
  const organizationIds = [...new Set(access.roles.flatMap((entry) => entry.organization_id ? [entry.organization_id] : []))];
  return { ...access, platformAdmin, organizationIds };
}

export const getStaffEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await getScope(context);
    let query = scope.supabaseAdmin
      .from("events")
      .select("id,title,start_date,end_date,is_completed,organization_id,organizations(name)")
      .order("start_date", { ascending: false });
    if (!scope.platformAdmin) {
      if (scope.organizationIds.length === 0) return [];
      query = query.in("organization_id", scope.organizationIds);
    }
    const { data, error } = await query;
    if (error) throw new Error("Events could not be loaded.");
    return data.map((event) => ({
      id: event.id,
      title: event.title,
      startDate: event.start_date,
      endDate: event.end_date,
      completed: event.is_completed,
      organizationId: event.organization_id,
      organizationName: event.organizations?.name ?? "Organization",
    }));
  });

export const getStaffDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await scope.supabaseAdmin
      .from("events")
      .select("id,title,organization_id,organizations(name,wallet_balance_credits)")
      .eq("id", data.eventId)
      .maybeSingle();
    if (event.error || !event.data) throw new Error("Event could not be loaded.");
    if (!scope.platformAdmin && !scope.organizationIds.includes(event.data.organization_id)) throw new Error("Event access is not permitted.");

    const { data: participants, error } = await scope.supabaseAdmin
      .from("participants")
      .select("checkin_status,certificate_issued_at")
      .eq("event_id", data.eventId);
    if (error) throw new Error("Event totals could not be loaded.");
    const checkedIn = participants.filter((participant) => participant.checkin_status).length;
    const certificates = participants.filter((participant) => participant.certificate_issued_at).length;
    return {
      eventTitle: event.data.title,
      organizationName: event.data.organizations?.name ?? "Organization",
      registered: participants.length,
      checkedIn,
      certificates,
      walletCredits: event.data.organizations?.wallet_balance_credits ?? 0,
    };
  });

export const getStaffRoster = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { data: event } = await scope.supabaseAdmin.from("events").select("organization_id").eq("id", data.eventId).maybeSingle();
    if (!event || (!scope.platformAdmin && !scope.organizationIds.includes(event.organization_id))) throw new Error("Event access is not permitted.");
    const { data: participants, error } = await scope.supabaseAdmin
      .from("participants")
      .select("id,certificate_id,name_english,name_devanagari,checkin_status,checkin_timestamp,certificate_issued_at")
      .eq("event_id", data.eventId)
      .order("name_english");
    if (error) throw new Error("The roster could not be loaded.");
    return participants.map((participant) => ({
      id: participant.id,
      certificateId: participant.certificate_id,
      name: participant.name_english,
      localName: participant.name_devanagari,
      checkedIn: participant.checkin_status,
      checkedInAt: participant.checkin_timestamp,
      certificateIssued: Boolean(participant.certificate_issued_at),
    }));
  });

export const getPlatformSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await getScope(context);
    if (!scope.platformAdmin) throw new Error("Platform administrator access is required.");
    const { data, error } = await scope.supabaseAdmin
      .from("platform_settings")
      .select("default_institutional_pro_quota,credit_to_inr_rate")
      .eq("id", "global_config")
      .single();
    if (error) throw new Error("Settings could not be loaded.");
    return { quota: data.default_institutional_pro_quota, rate: data.credit_to_inr_rate };
  });

export const updatePlatformSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ quota: z.number().int().min(100).max(15000), rate: z.number().min(0.5).max(2) }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!scope.platformAdmin) throw new Error("Platform administrator access is required.");
    const { error } = await scope.supabaseAdmin
      .from("platform_settings")
      .update({ default_institutional_pro_quota: data.quota, credit_to_inr_rate: data.rate })
      .eq("id", "global_config");
    if (error) throw new Error("Settings could not be saved.");
    await scope.supabaseAdmin.from("audit_logs").insert({
      action: "platform_settings_updated",
      performed_by: context.userId,
      metadata: { quota: data.quota, rate: data.rate },
    });
    return { ok: true as const };
  });

export const getStaffManagement = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await getScope(context);
    if (!scope.platformAdmin) throw new Error("Platform administrator access is required.");
    const [{ data: organizations, error: organizationsError }, { data: roleRows, error: rolesError }, usersResult] = await Promise.all([
      scope.supabaseAdmin.from("organizations").select("id,name").order("name"),
      scope.supabaseAdmin.from("user_roles").select("id,user_id,role,organization_id,organizations(name)").order("created_at"),
      scope.supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
    if (organizationsError || rolesError || usersResult.error) throw new Error("Staff assignments could not be loaded.");
    const usersById = new Map(usersResult.data.users.map((user) => [user.id, user.email ?? "Unknown account"]));
    return {
      organizations: organizations ?? [],
      assignments: (roleRows ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id,
        email: usersById.get(row.user_id) ?? "Unknown account",
        role: row.role,
        organizationId: row.organization_id,
        organizationName: row.organizations?.name ?? null,
      })),
    };
  });

export const assignStaffRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => assignStaffSchema.parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!scope.platformAdmin) throw new Error("Platform administrator access is required.");
    const organizationId = data.role === "platform_admin" ? null : data.organizationId;
    if (data.role !== "platform_admin" && !organizationId) throw new Error("Choose an organization for this role.");

    const usersResult = await scope.supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersResult.error) throw new Error("The account could not be checked.");
    const user = usersResult.data.users.find((candidate) => candidate.email?.toLowerCase() === data.email);
    if (!user) throw new Error("No confirmed staff account uses this email. Ask the person to sign up first.");

    const { error: contactError } = await scope.supabaseAdmin.from("staff_contacts").upsert({
      user_id: user.id,
      mobile_number: data.mobileNumber,
      is_active: true,
    });
    if (contactError) throw new Error("The staff mobile number could not be saved.");

    let existingQuery = scope.supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", user.id)
      .eq("role", data.role);
    existingQuery = organizationId ? existingQuery.eq("organization_id", organizationId) : existingQuery.is("organization_id", null);
    const { data: existingRole, error: existingError } = await existingQuery.maybeSingle();
    if (existingError) throw new Error("The staff role could not be checked.");
    if (!existingRole) {
      const { error: roleError } = await scope.supabaseAdmin.from("user_roles").insert({
        user_id: user.id,
        role: data.role as StaffRole,
        organization_id: organizationId,
      });
      if (roleError) throw new Error("The staff role could not be assigned.");
    }
    await scope.supabaseAdmin.from("audit_logs").insert({
      organization_id: organizationId,
      action: "staff_role_assigned",
      performed_by: context.userId,
      metadata: { assigned_user_id: user.id, role: data.role },
    });
    return { ok: true as const };
  });

export const revokeStaffRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assignmentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!scope.platformAdmin) throw new Error("Platform administrator access is required.");
    const { data: assignment, error: assignmentError } = await scope.supabaseAdmin
      .from("user_roles")
      .select("id,user_id,role,organization_id")
      .eq("id", data.assignmentId)
      .maybeSingle();
    if (assignmentError || !assignment) throw new Error("The staff assignment was not found.");
    if (assignment.user_id === context.userId && assignment.role === "platform_admin") {
      throw new Error("You cannot remove your own Platform SuperAdmin role.");
    }
    const { error } = await scope.supabaseAdmin.from("user_roles").delete().eq("id", assignment.id);
    if (error) throw new Error("The staff role could not be removed.");
    await scope.supabaseAdmin.from("audit_logs").insert({
      organization_id: assignment.organization_id,
      action: "staff_role_revoked",
      performed_by: context.userId,
      metadata: { assigned_user_id: assignment.user_id, role: assignment.role },
    });
    return { ok: true as const };
  });
async function requireEventAccess(scope: Awaited<ReturnType<typeof getScope>>, eventId: string) {
  const { data: event } = await scope.supabaseAdmin.from("events").select("id,title,organization_id").eq("id", eventId).maybeSingle();
  if (!event || (!scope.platformAdmin && !scope.organizationIds.includes(event.organization_id))) throw new Error("Event access is not permitted.");
  return event;
}

export const getScanRoster = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    const { data: participants, error } = await scope.supabaseAdmin
      .from("participants")
      .select("id,certificate_id,name_english,mobile_number,checkin_status,checkin_timestamp")
      .eq("event_id", data.eventId);
    if (error) throw new Error("The roster could not be downloaded.");
    return {
      eventTitle: event.title,
      downloadedAt: new Date().toISOString(),
      participants: participants.map((p) => ({
        id: p.id,
        eventId: data.eventId,
        certificateId: p.certificate_id.toUpperCase(),
        name: p.name_english,
        mobileSuffix: p.mobile_number.slice(-4),
        checkinStatus: p.checkin_status,
        checkedInAt: p.checkin_timestamp ?? undefined,
      })),
    };
  });

export const syncCheckins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(),
    checkins: z.array(z.object({ certificateId: z.string().min(3).max(24), checkedInAt: z.string().datetime() })).max(500),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    const results: { certificateId: string; status: "accepted" | "duplicate" | "unknown"; checkedInAt?: string | undefined }[] = [];
    for (const item of data.checkins) {
      const certificateId = item.certificateId.toUpperCase();
      const scanned = new Date(item.checkedInAt).getTime();
      const checkedInAt = new Date(Math.min(scanned, Date.now())).toISOString();
      const { data: updated, error } = await scope.supabaseAdmin
        .from("participants")
        .update({ checkin_status: true, checkin_timestamp: checkedInAt, checkin_operator_id: context.userId })
        .eq("event_id", data.eventId)
        .eq("certificate_id", certificateId)
        .eq("checkin_status", false)
        .select("id")
        .maybeSingle();
      if (error) throw new Error("Check-ins could not be synced.");
      if (updated) {
        results.push({ certificateId, status: "accepted", checkedInAt });
        continue;
      }
      const { data: existing } = await scope.supabaseAdmin
        .from("participants")
        .select("checkin_timestamp")
        .eq("event_id", data.eventId)
        .eq("certificate_id", certificateId)
        .maybeSingle();
      results.push(existing
        ? { certificateId, status: "duplicate", checkedInAt: existing.checkin_timestamp ?? undefined }
        : { certificateId, status: "unknown" });
    }
    if (results.length) {
      await scope.supabaseAdmin.from("audit_logs").insert({
        organization_id: event.organization_id,
        event_id: data.eventId,
        action: "gate_checkins_synced",
        performed_by: context.userId,
        metadata: {
          accepted: results.filter((r) => r.status === "accepted").length,
          duplicates: results.filter((r) => r.status === "duplicate").map((r) => r.certificateId),
          unknown: results.filter((r) => r.status === "unknown").map((r) => r.certificateId),
        },
      });
    }
    return { results };
  });
