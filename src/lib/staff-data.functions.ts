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