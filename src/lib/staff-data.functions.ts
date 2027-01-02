import { ratesFor, splitFee } from "./convenience-fee";
import { AI_UNAVAILABLE } from "./ai-service";
import { createHmac } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import { isEventOver } from "@/lib/event-dates";
import { detailsReady, type EventSetup } from "@/lib/event-checklist";
import { canInviteTeam } from "@/lib/team-rules";
import { BIO_MAX, linkedinUrl, speakerDetails } from "@/lib/speaker-details";
import { pictureFitSchema } from "@/lib/picture-fit";
import { ROLE_IDS } from "./participant-roles";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { aiColours, bannerColourLine } from "./ai-guidance";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FALLBACK_LANGUAGES, LANGUAGE_CODES, MAX_LANGUAGES, langInfo, resolveLanguages } from "./languages";
import type { Database } from "@/integrations/supabase/types";
import { feeFor, paymentFieldsFor, pendingFeeUpdates, type FeeTier } from "./event-fees";
import type { PageImage } from "./event-intake";
import { contactKeys, rosterEmail, rosterMobile } from "./roster-contact";
import { isOnlineEvent, meetingLink } from "./online-join";
import { GROUP_SIZE } from "./groups";
import { certificateBatchSchema, readCertificateBatch } from "./certificate-batch";

type StaffContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
};

type StaffRoleRow = Database["public"]["Tables"]["user_roles"]["Row"];

/** Certificate allowance status of one organization, from SuperAdmin plan settings + any special limit. Pay-per-event counts the given event for its whole life; other plans count this month. */
async function orgQuotaStatus(db: SupabaseClient<Database>, orgId: string, eventId?: string, certificateOnly = false) {
  const { allowanceFor, countsPerEvent, quotaState } = await import("./quota");
  const { certificatesUsed, allowanceEvent } = await import("./quota.server");
  const [{ data: o }, { data: s }] = await Promise.all([
    db.from("organizations").select("tier,custom_certificate_quota,wallet_balance_credits").eq("id", orgId).maybeSingle(),
    db.from("platform_settings").select("default_free_tier_monthly_quota,default_pay_per_event_quota,default_conference_pro_quota,default_institutional_pro_quota,default_enterprise_quota,credits_per_certificate").eq("id", "global_config").maybeSingle(),
  ]);
  const tier = (o?.tier ?? "free_community") as "free_community" | "pay_per_event" | "institutional_pro" | "enterprise";
  const scopedEvent = await allowanceEvent(db, orgId, tier, eventId, certificateOnly);
  const quota = allowanceFor(tier, o?.custom_certificate_quota ?? null, {
    free_community: s?.default_free_tier_monthly_quota ?? 0, pay_per_event: s?.default_pay_per_event_quota ?? 0, conference_pro: s?.default_conference_pro_quota ?? 0,
    institutional_pro: s?.default_institutional_pro_quota ?? 0, enterprise: s?.default_enterprise_quota ?? 0,
  }, certificateOnly, scopedEvent?.event_level);
  const used = await certificatesUsed(db, orgId, tier, scopedEvent?.id ?? eventId, certificateOnly); const walletCredits = o?.wallet_balance_credits ?? 0;
  const certCost = Math.max(0, Number(s?.credits_per_certificate ?? 1));
  return { tier, quota, used, walletCredits, certCost, perEvent: countsPerEvent(tier, certificateOnly), state: quotaState(quota, used, walletCredits, certCost) };
}
type StaffRole = Database["public"]["Enums"]["app_role"];

const assignStaffSchema = z.object({
  email: z.string().email().transform((value) => value.trim().toLowerCase()),
  mobileNumber: z.string().regex(/^\+[1-9]\d{7,14}$/, "Use an international mobile number, for example +919876543210."),
  role: z.enum(["platform_admin", "org_admin", "event_manager", "volunteer"]),
  organizationId: z.string().uuid().nullable(),
});

export async function requireVerifiedStaff(context: StaffContext) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
  // All three reads go out together: this check runs before every staff action.
  const [{ data: roles, error: rolesError }, { data: contact, error: contactError }, { data: verification }] = await Promise.all([
    context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId),
    context.supabase.from("staff_contacts").select("is_active").eq("user_id", context.userId).maybeSingle(),
    supabaseAdmin
      .from("otp_challenges")
      .select("id")
      .eq("user_id", context.userId)
      .in("purpose", ["staff_auth", "workspace_mobile"])
      .not("consumed_at", "is", null)
      .gte("consumed_at", since)
      .limit(1)
      .maybeSingle(),
  ]);
  if (rolesError || contactError || !contact?.is_active || !roles?.length) throw new Error("Staff access is required.");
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
      .select("id,title,event_type,start_date,end_date,is_completed,is_published,organization_id,venue_name,event_page_content,groups_enabled,organizations(name)")
      .order("start_date", { ascending: false });
    if (!scope.platformAdmin) {
      if (scope.organizationIds.length === 0) return [];
      query = query.in("organization_id", scope.organizationIds);
    }
    const { data, error } = await query;
    if (error) throw new Error("Events could not be loaded.");
    return data.map((event) => {
      const content = (event.event_page_content ?? {}) as { speakers?: { name?: string; role?: string }[]; allow_papers?: boolean; has_awards?: boolean };
      return {
        id: event.id,
        title: event.title,
        eventType: event.event_type,
        startDate: event.start_date,
        endDate: event.end_date,
        completed: event.is_completed,
        published: event.is_published,
        organizationId: event.organization_id,
        organizationName: event.organizations?.name ?? "Organization",
        venueName: event.venue_name ?? "",
        allowPapers: Boolean(content.allow_papers),
        hasAwards: Boolean(content.has_awards),
        certificateBatch: readCertificateBatch(event.event_page_content),
        groupsEnabled: event.groups_enabled,
        speakers: (Array.isArray(content.speakers) ? content.speakers : [])
          .filter((s) => s && typeof s.name === "string" && s.name.trim())
          .slice(0, 3).map((s) => ({ name: String(s.name).slice(0, 80), role: String(s.role ?? "").slice(0, 120) })),
      };
    });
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

export const getOrgOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  // Any stale/foreign value in the browser (e.g. the SuperAdmin "all orgs" marker) falls back to the user's first allowed organization instead of failing.
  .inputValidator((input) => z.object({ organizationId: z.string().max(80).nullable() }).transform((v) => ({ organizationId: v.organizationId && z.string().uuid().safeParse(v.organizationId).success ? v.organizationId : null })).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const db = scope.supabaseAdmin;
    const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(db);
    const { planValidity } = await import("./plan-validity");
    let orgQuery = db.from("organizations").select("id,name,wallet_balance_credits,tier,paid_event_passes,conference_passes,plan_started_at,plan_expires_at,lapsed_tier").order("name");
    if (!scope.platformAdmin) {
      if (scope.organizationIds.length === 0) return { orgs: [], org: null };
      orgQuery = orgQuery.in("id", scope.organizationIds);
    }
    const { data: orgs, error: orgError } = await orgQuery;
    if (orgError) throw new Error("Organizations could not be loaded.");
    const org = orgs.find((o) => o.id === data.organizationId) ?? orgs[0];
    if (!org) return { orgs: [], org: null };
    const { data: events, error } = await db.from("events").select("id,title,start_date,end_date,is_completed,is_published,venue_name,certificate_only").eq("organization_id", org.id).order("start_date", { ascending: false });
    if (error) throw new Error("Events could not be loaded.");
    const now = Date.now();
    const statusOf = (e: (typeof events)[number]): "live" | "upcoming" | "completed" | "draft" => !e.is_published && !e.is_completed ? "draft" : e.is_completed || isEventOver(e.start_date, e.end_date, now) ? "completed" : new Date(e.start_date).getTime() <= now ? "live" : "upcoming";
    const ids = events.map((e) => e.id);
    const count = async (f?: "checkin" | "cert", eventIds = ids) => {
      if (eventIds.length === 0) return 0;
      let q = db.from("participants").select("id", { count: "exact", head: true }).in("event_id", eventIds);
      if (f === "checkin") q = q.eq("checkin_status", true);
      if (f === "cert") q = q.not("certificate_issued_at", "is", null);
      const { count: c } = await q;
      return c ?? 0;
    };
    const recent = [...events].sort((a, b) => { const r = { live: 0, upcoming: 1, draft: 2, completed: 3 } as const; return r[statusOf(a)] - r[statusOf(b)]; });
    const [registered, checkedIn, certificates, recentCounts, quota] = await Promise.all([count(), count("checkin"), count("cert"), Promise.all(recent.map((e) => count(undefined, [e.id]))), orgQuotaStatus(db, org.id)]);
    const statuses = events.map(statusOf);
    return {
      orgs: orgs.map((o) => ({ id: o.id, name: o.name, tier: o.tier })),
      org: {
        id: org.id, name: org.name, tier: org.tier, plan: planValidity(org), walletCredits: org.wallet_balance_credits ?? 0, passes: (org.paid_event_passes ?? 0) + (org.conference_passes ?? 0),
        totalEvents: events.length, fullEvents: events.filter((e) => !e.certificate_only).length,
        live: statuses.filter((s) => s === "live").length,
        upcoming: statuses.filter((s) => s === "upcoming").length,
        completed: statuses.filter((s) => s === "completed").length,
        draft: statuses.filter((s) => s === "draft").length,
        registered, checkedIn, certificates, quota,
        recent: recent.map((e, i) => ({ id: e.id, title: e.title, startDate: e.start_date, endDate: (e as any).end_date as string | null, venue: e.venue_name ?? "", status: statusOf(e), certificateOnly: Boolean(e.certificate_only), registered: recentCounts[i] ?? 0 })),
      },
    };
  });


/** Last 90 days of registrations, attendance and fees for one organization. Volunteers never receive money figures. */
export const getOrgTrend = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ organizationId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!scope.platformAdmin && !scope.organizationIds.includes(data.organizationId)) throw new Error("Organization access is not permitted.");
    const seesMoney = scope.platformAdmin || scope.roles.some((r) => r.organization_id === data.organizationId && r.role !== "volunteer");
    const { buildTrend, istDay, trendStart } = await import("./org-trend");
    const now = Date.now(); const since = trendStart(now); const db = scope.supabaseAdmin;
    // The database returns at most 1,000 rows per request, so read page by page.
    type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
    async function all<T>(page: (from: number, to: number) => Page<T>) {
      const out: T[] = [];
      for (let from = 0; ; from += 1000) {
        const { data: rows, error } = await page(from, from + 999);
        if (error || !rows) throw new Error("The activity chart could not be loaded.");
        out.push(...rows);
        if (rows.length < 1000) return out;
      }
    }
    const org = data.organizationId;
    const [registered, attended, paid] = await Promise.all([
      all((a, b) => db.from("participants").select("created_at,events!inner(organization_id)").eq("events.organization_id", org).gte("created_at", since).order("id").range(a, b)),
      all((a, b) => db.from("participants").select("checkin_timestamp,events!inner(organization_id)").eq("events.organization_id", org).eq("checkin_status", true).gte("checkin_timestamp", since).order("id").range(a, b)),
      seesMoney ? all((a, b) => db.from("participants").select("payment_received_at,amount_paid_inr,events!inner(organization_id)").eq("events.organization_id", org).eq("payment_status", "paid").gte("payment_received_at", since).order("id").range(a, b)) : Promise.resolve([]),
    ]);
    return {
      seesMoney,
      points: buildTrend({
        registeredAt: registered.map((r) => r.created_at),
        checkedInAt: attended.flatMap((r) => (r.checkin_timestamp ? [r.checkin_timestamp] : [])),
        payments: paid.flatMap((r) => (r.payment_received_at ? [{ at: r.payment_received_at, amount: Number(r.amount_paid_inr ?? 0) }] : [])),
      }, istDay(now)),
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
      .select("id,certificate_id,name_english,name_devanagari,mobile_number,email,organization_or_school,designation_or_grade,guardian_name,registration_source,checkin_status,checkin_timestamp,attendance_mode,certificate_issued_at,certificate_downloaded_at,certificate_ready_notified_at,participant_role,role_detail,certificate_enabled,photo_url,payment_status,payment_mode,fee_category,fee_due_inr,amount_paid_inr,group:event_groups!participants_group_id_fkey(id,name,group_code,lead_participant_id)")
      .eq("event_id", data.eventId)
      .order("name_english");
    if (error) throw new Error("The roster could not be loaded.");
    return participants.map((participant) => ({
      id: participant.id,
      certificateId: participant.certificate_id,
      name: participant.name_english,
      localName: participant.name_devanagari,
      mobile: participant.mobile_number,
      email: participant.email,
      organization: participant.organization_or_school,
      designation: participant.designation_or_grade,
      guardianName: participant.guardian_name,
      source: participant.registration_source as "web" | "excel" | "manual",
      checkedIn: participant.checkin_status,
      checkedInAt: participant.checkin_timestamp,
      attendedOnline: participant.checkin_status && participant.attendance_mode === "online",
      certificateIssued: Boolean(participant.certificate_issued_at),
      certificateDownloaded: Boolean(participant.certificate_downloaded_at),
      readyNotified: Boolean(participant.certificate_ready_notified_at),
      role: participant.participant_role,
      roleDetail: participant.role_detail,
      hasPhoto: Boolean(participant.photo_url),
      certificateEnabled: participant.certificate_enabled,
      paymentStatus: participant.payment_status,
      paymentMode: participant.payment_mode,
      amountPaid: participant.amount_paid_inr ?? 0,
      feeCategory: participant.fee_category,
      feeDue: participant.fee_due_inr ?? 0,
      groupId: participant.group?.id ?? null,
      groupName: participant.group?.name ?? null,
      groupCode: participant.group?.group_code ?? null,
      groupRole: participant.group ? (participant.group.lead_participant_id === participant.id ? "lead" as const : "member" as const) : null,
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
      .select("id,certificate_id,name_english,mobile_number,checkin_status,checkin_timestamp,organization_or_school,participant_role,role_detail,photo_url,payment_status,fee_due_inr,fee_category")
      .eq("event_id", data.eventId);
    if (error) throw new Error("The roster could not be downloaded.");
    // Photo links last a full event day so the gate can match faces after one download.
    const photoMap: Record<string, string> = {};
    const refs = [...new Set(participants.map((p) => p.photo_url).filter((r): r is string => !!r && r.startsWith("asset:")))];
    await Promise.all(refs.map(async (ref) => {
      const { data: s } = await scope.supabaseAdmin.storage.from("certificate-assets").createSignedUrl(ref.slice(6), 43200);
      if (s?.signedUrl) photoMap[ref] = s.signedUrl;
    }));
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
        organization: p.organization_or_school ?? undefined,
        role: p.participant_role,
        roleDetail: p.role_detail ?? undefined,
        photoUrl: p.photo_url ? photoMap[p.photo_url] : undefined,
        feeDue: p.payment_status === "pending" && (p.fee_due_inr ?? 0) > 0 ? Number(p.fee_due_inr) : 0,
        feeCategory: p.fee_category ?? undefined,
        complimentary: p.payment_status === "exempt",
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

const managerRoles: StaffRole[] = ["platform_admin", "org_admin", "event_manager"];

function canManageOrg(scope: Awaited<ReturnType<typeof getScope>>, organizationId: string) {
  return scope.platformAdmin || scope.roles.some((r) => r.organization_id === organizationId && managerRoles.includes(r.role));
}

/** The event page as it will look once published, for the event's own team only; visitors still get nothing until Publish. */
export const getEventPreview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { canPreviewEvent } = await import("./event-preview");
    const { data: row } = await scope.supabaseAdmin.from("events").select("*, organizations(name)").eq("id", data.eventId).maybeSingle();
    if (!row || !canPreviewEvent(scope.platformAdmin, scope.organizationIds, row.organization_id)) return null;
    const { buildEventPage } = await import("./cergema.functions");
    return { event: await buildEventPage(scope.supabaseAdmin, row), published: row.is_published };
  });

export const getEventEditorData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const scope = await getScope(context);
    const orgIds = scope.roles.filter((r) => r.organization_id && managerRoles.includes(r.role)).map((r) => r.organization_id as string);
    if (!scope.platformAdmin && orgIds.length === 0) return { organizations: [], events: [], defaultRates: ratesFor(null, null), coverUrls: {} as Record<string, string> };
    let orgQ = scope.supabaseAdmin.from("organizations").select("id,name,preferred_languages,tier,paid_event_passes,conference_passes").order("name");
    let evQ = scope.supabaseAdmin.from("events").select("id,organization_id,title,slug,event_type,start_date,end_date,venue_name,hero_image_url,description_bilingual,event_page_content,rules_and_guidelines,is_published,is_registration_open,is_completed,sponsors,is_paid,registration_fee_inr,online_fee_on_top,event_payout_settings(gateway_fee_percent,platform_fee_percent),allow_spot_payment,fee_tiers,early_bird_until,certificate_only,event_level,groups_enabled,group_max_size,group_switch_allowed,group_lock_at,event_online_settings(meeting_url,join_note,recording_url)").order("start_date", { ascending: false });
    if (!scope.platformAdmin) { orgQ = orgQ.in("id", orgIds); evQ = evQ.in("organization_id", orgIds); }
    const [orgs, evs, ps] = await Promise.all([orgQ, evQ, scope.supabaseAdmin.from("platform_settings").select("default_languages,default_gateway_fee_percent,default_platform_fee_percent").eq("id", "global_config").maybeSingle()]);
    if (orgs.error || evs.error) throw new Error("Could not load events.");
    const platformLanguages = resolveLanguages(null, (ps.data as any)?.default_languages);
    const { signRefs, signRefsBatch } = await import("./template-assets.server");
    const partnerRefs = evs.data.flatMap((e) => (Array.isArray(e.sponsors) ? e.sponsors : []).map((p: any) => (typeof p?.logoUrl === "string" ? p.logoUrl : null)));
    const speakerRefs = evs.data.flatMap((e) => { const sp = (e.event_page_content as { speakers?: unknown } | null)?.speakers; return (Array.isArray(sp) ? sp : []).map((x: any) => (typeof x?.photo === "string" ? x.photo : null)); });
    const coverUrls = { ...(await signRefs(scope.supabaseAdmin, [...evs.data.map((e) => e.hero_image_url), ...partnerRefs])), ...(await signRefsBatch(scope.supabaseAdmin, speakerRefs)) };
    const { canCreateEvent, fullEventCost } = await import("./event-limits");
    const fullCount = (orgId: string) => evs.data.filter((e) => e.organization_id === orgId && !e.certificate_only).length;
    return { coverUrls, platformLanguages, defaultRates: ratesFor(null, ps.data), organizations: orgs.data.map((o) => ({ id: o.id, name: o.name, tier: o.tier as string, fullEventAllowed: canCreateEvent(o.tier, fullCount(o.id), (o.paid_event_passes ?? 0) + (o.conference_passes ?? 0)), fullEventCost: fullEventCost(o.tier, fullCount(o.id), (o.paid_event_passes ?? 0) + (o.conference_passes ?? 0)), standardPasses: o.paid_event_passes ?? 0, conferencePasses: o.conference_passes ?? 0, customLanguages: Array.isArray(o.preferred_languages) ? (o.preferred_languages as string[]) : null, languages: resolveLanguages(o.preferred_languages, platformLanguages) })), events: evs.data };
  });

export const setOrganizationLanguages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), languages: z.array(z.enum(LANGUAGE_CODES)).min(1).max(MAX_LANGUAGES).refine((a) => new Set(a).size === a.length).nullable() }).parse(i))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context);
    const allowed = scope.platformAdmin || scope.roles.some((r) => r.organization_id === data.organizationId && r.role === "org_admin");
    if (!allowed) return { ok: false as const, message: "Only the organization admin can change languages." };
    const { error } = await scope.supabaseAdmin.from("organizations").update({ preferred_languages: data.languages } as any).eq("id", data.organizationId);
    if (error) return { ok: false as const, message: "Languages could not be saved." };
    await scope.supabaseAdmin.from("audit_logs").insert({ action: "organization_languages_updated", organization_id: data.organizationId, performed_by: context.userId, metadata: { languages: data.languages } } as any);
    return { ok: true as const };
  });

const eventSchema = z.object({
  id: z.string().uuid().nullable(),
  organizationId: z.string().uuid(),
  title: z.string().trim().min(3).max(160),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes.").max(80),
  eventType: z.enum(["in_person", "virtual", "hybrid"]),
  startDate: z.string().min(10),
  endDate: z.string().min(10),
  timezone: z.string().max(64).optional(),
  isPaid: z.boolean().default(false),
  feeInr: z.number().int().min(0).max(100000).default(0),
  feePaidBy: z.enum(["participant", "organizer"]).default("organizer"),
  allowSpotPayment: z.boolean().default(true),
  feeTiers: z.array(z.object({ name: z.string().trim().min(1).max(60), fee: z.number().int().min(0).max(100000), earlyFee: z.number().int().min(0).max(100000).nullable() })).max(10).default([]),
  earlyBirdUntil: z.string().datetime({ offset: true }).nullable().default(null),
  earlyFeeInr: z.number().int().min(0).max(100000).nullable().default(null),
  committee: z.array(z.object({ group: z.string().trim().max(80), names: z.string().max(3000) })).max(15).default([]),
  venueName: z.string().trim().max(200).nullable(),
  /** Online and hybrid events only; kept apart from the event itself, which visitors can read. */
  meetingUrl: z.string().trim().max(500).refine((v) => !v || meetingLink(v) !== null, "Please check the meeting link.").nullable().optional(),
  joinNote: z.string().trim().max(300).nullable().optional(),
  recordingUrl: z.string().trim().max(500).refine((v) => !v || meetingLink(v) !== null, "Please check the recording link.").nullable().optional(),
  heroImageUrl: z.union([z.string().trim().url().max(500), z.string().regex(/^asset:covers\/[\w\-./]+$/).max(300)]).nullable(),
  /** Which part of the cover picture is in view; kept with the page content. */
  coverFit: pictureFitSchema.nullable().optional(),
  descriptions: z.record(z.enum(LANGUAGE_CODES), z.string().max(5000)),
  rules: z.string().max(5000).nullable(),
  speakers: z.array(z.object({ name: z.string().trim().min(1).max(120), role: z.string().trim().max(160), photo: z.string().regex(/^asset:speakers\/[\w\-./]+$/).max(300).nullable().default(null),
    organization: z.string().trim().max(160).optional(), bio: z.string().trim().max(BIO_MAX).optional(), session: z.string().trim().max(200).optional(),
    linkedin: z.string().trim().max(300).refine((v) => !v || linkedinUrl(v) !== null, "Please paste a LinkedIn link that starts with https://www.linkedin.com/").optional() })).max(50),
  schedule: z.array(z.object({ time: z.string().trim().min(1).max(40), title: z.string().trim().min(1).max(200) })).max(80),
  videoTeaserUrl: z.string().trim().url().max(500).nullable(),
  partners: z.array(z.object({ name: z.string().trim().min(1).max(120), role: z.string().trim().max(80), logoUrl: z.string().regex(/^asset:partners\/[\w\-./]+$/).max(300).nullable() })).max(8).default([]),
  isPublished: z.boolean(),
  isRegistrationOpen: z.boolean(),
  isCompleted: z.boolean(),
  allowPapers: z.boolean().default(false),
  hasAwards: z.boolean().default(false),
  groupsEnabled: z.boolean().default(false),
  groupMaxSize: z.number().int().min(GROUP_SIZE.min).max(GROUP_SIZE.max).default(GROUP_SIZE.usual),
  groupSwitchAllowed: z.boolean().default(true),
  groupLockAt: z.string().datetime({ offset: true }).nullable().default(null),
  certificateOnly: z.boolean().default(false),
  certificateBatch: certificateBatchSchema.nullable().optional(),
  /** New full event only: which pass to use when one is needed. */
  level: z.enum(["standard", "conference_pro"]).nullable().optional(),
});

/** The unused-pass column of one kind, as an update. */
const passCount = (col: "conference_passes" | "paid_event_passes", n: number) => col === "conference_passes" ? { conference_passes: n } : { paid_event_passes: n };

/** One way only: a certificate batch becomes a full event (still a draft), using the pilot or one Event Pass exactly like a new full event. */
export const turnIntoFullEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), level: z.enum(["standard", "conference_pro"]).nullable().optional() }).parse(input))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context); const db = scope.supabaseAdmin;
    const { data: ev } = await db.from("events").select("id,title,organization_id,certificate_only").eq("id", data.eventId).maybeSingle();
    if (!ev || !canManageOrg(scope, ev.organization_id)) return { ok: false as const, message: "Event not found." };
    if (!ev.certificate_only) return { ok: true as const, cost: "included" as const };
    const { FREE_EVENT_LIMIT_MESSAGE } = await import("./event-limits"); const { planFullEvent } = await import("./event-level");
    const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(db, ev.organization_id);
    const [{ data: org }, { count }] = await Promise.all([
      db.from("organizations").select("tier,paid_event_passes,conference_passes").eq("id", ev.organization_id).maybeSingle(),
      db.from("events").select("id", { count: "exact", head: true }).eq("organization_id", ev.organization_id).eq("certificate_only", false),
    ]);
    const { cost, level } = planFullEvent(org?.tier, count ?? 0, { standard: org?.paid_event_passes ?? 0, conference: org?.conference_passes ?? 0 }, data.level);
    if (cost === "blocked") return { ok: false as const, blocked: true as const, message: FREE_EVENT_LIMIT_MESSAGE };
    // One pass of the chosen kind is used by this one event.
    const col = level === "conference_pro" ? "conference_passes" : "paid_event_passes"; const passes = org?.[col] ?? 0;
    if (cost === "pass") {
      // The equality check stops two requests spending the same pass.
      const used = await db.from("organizations").update(passCount(col, passes - 1)).eq("id", ev.organization_id).eq(col, passes).select("id");
      if (!used.data?.length) return { ok: false as const, message: "Please try again." };
    }
    const turned = await db.from("events").update({ certificate_only: false, event_level: level }).eq("id", ev.id).eq("certificate_only", true).select("id");
    if (!turned.data?.length) {
      if (cost === "pass") await db.from("organizations").update(passCount(col, passes)).eq("id", ev.organization_id).eq(col, passes - 1);
      return { ok: false as const, message: "Could not change this. Please try again." };
    }
    await db.from("audit_logs").insert({ organization_id: ev.organization_id, event_id: ev.id, action: "batch_turned_into_event", performed_by: context.userId, metadata: { title: ev.title, cost, level, ...(cost === "pass" ? { passesLeft: passes - 1 } : {}) } });
    return { ok: true as const, cost, level };
  });

export const saveEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => eventSchema.parse(input))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "You cannot manage events for this organization." };
    if (new Date(data.endDate) < new Date(data.startDate)) return { ok: false as const, message: "End date must be after the start date." };
    // The kind is chosen once, when the event is made; saving settings never changes it.
    let certificateOnly = data.certificateOnly;
    let savedBatch: ReturnType<typeof readCertificateBatch> = null;
    // What a new full event unlocks; fixed here, when it is made.
    let newLevel: "standard" | "conference_pro" = "standard";
    if (data.id) {
      const existing = await scope.supabaseAdmin.from("events").select("organization_id,certificate_only,event_page_content").eq("id", data.id).maybeSingle();
      if (!existing.data || !canManageOrg(scope, existing.data.organization_id)) return { ok: false as const, message: "Event not found." };
      certificateOnly = existing.data.certificate_only;
      savedBatch = readCertificateBatch(existing.data.event_page_content);
    } else if (!certificateOnly) {
      // Only a full event uses the pilot or an Event Pass; a certificate batch needs neither and is never counted.
      const { FREE_EVENT_LIMIT_MESSAGE } = await import("./event-limits"); const { planFullEvent, PASS_LABEL } = await import("./event-level");
      const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(scope.supabaseAdmin, data.organizationId);
      const [{ data: org }, { count }] = await Promise.all([
        scope.supabaseAdmin.from("organizations").select("tier,paid_event_passes,conference_passes").eq("id", data.organizationId).maybeSingle(),
        scope.supabaseAdmin.from("events").select("id", { count: "exact", head: true }).eq("organization_id", data.organizationId).eq("certificate_only", false),
      ]);
      const plan = planFullEvent(org?.tier, count ?? 0, { standard: org?.paid_event_passes ?? 0, conference: org?.conference_passes ?? 0 }, data.level);
      if (plan.cost === "blocked") return { ok: false as const, message: data.level ? `You have no ${PASS_LABEL[data.level]} left. Please buy one to make this event.` : FREE_EVENT_LIMIT_MESSAGE };
      newLevel = plan.level;
      if (plan.cost === "pass") {
        // Use up one pass of the chosen kind; the equality check stops two saves spending the same pass.
        const col = plan.level === "conference_pro" ? "conference_passes" : "paid_event_passes"; const passes = org?.[col] ?? 0;
        const used = await scope.supabaseAdmin.from("organizations").update(passCount(col, passes - 1)).eq("id", data.organizationId).eq(col, passes).select("id");
        if (!used.data?.length) return { ok: false as const, message: "Please try again." };
        await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: data.organizationId, action: "event_pass_used", performed_by: context.userId, metadata: { passesLeft: passes - 1, level: plan.level, title: data.title } });
      }
    }
    const nextBatch = certificateOnly ? (data.certificateBatch ?? savedBatch) : savedBatch;
    if (certificateOnly && nextBatch) {
      if (data.id && JSON.stringify(savedBatch) !== JSON.stringify(nextBatch)) {
        const issued = await scope.supabaseAdmin.from("participants").select("id").eq("event_id", data.id).not("certificate_issued_at", "is", null).limit(1);
        if (issued.error) return { ok: false as const, message: "Could not check issued certificates. Please try again." };
        if (issued.data?.length) return { ok: false as const, message: "Certificates are already issued. Their purpose, issue date and validity cannot be changed. Create a new batch instead." };
      }
    }
    const visible = (await import("./event-kind")).visibilityFor(certificateOnly, data);
    const row = {
      certificate_only: certificateOnly,
      organization_id: data.organizationId, title: data.title, slug: data.slug, event_type: data.eventType,
      start_date: new Date(data.startDate).toISOString(), end_date: new Date(data.endDate).toISOString(),
      venue_name: data.venueName || null, hero_image_url: data.heroImageUrl || null,
      description_bilingual: Object.fromEntries(Object.entries(data.descriptions).filter(([, v]) => v && v.trim())),
      event_page_content: { ...(nextBatch ? { certificate_batch: nextBatch } : {}), show_speakers: data.speakers.length > 0, speakers: data.speakers.map((sp) => ({ name: sp.name, role: sp.role, ...speakerDetails(sp), photo: sp.photo?.startsWith(`asset:speakers/${data.organizationId}/`) ? sp.photo : null })), show_schedule: data.schedule.length > 0, schedule: data.schedule, show_downloads: data.isCompleted, video_teaser_url: data.videoTeaserUrl ?? "", timezone: data.timezone ?? "Asia/Kolkata", allow_papers: data.allowPapers, has_awards: data.hasAwards, committee: data.committee, ...(data.heroImageUrl && data.coverFit ? { cover_fit: data.coverFit } : {}), early_fee_inr: data.isPaid && data.feeTiers.length === 0 && data.earlyBirdUntil ? data.earlyFeeInr : null },
      rules_and_guidelines: data.rules || null,
      sponsors: data.partners,
      is_published: visible.isPublished, is_registration_open: visible.isRegistrationOpen, is_completed: data.isCompleted,
      is_paid: data.isPaid && (data.feeInr > 0 || data.feeTiers.some((t) => t.fee > 0)), registration_fee_inr: data.isPaid ? data.feeInr : 0, online_fee_on_top: data.feePaidBy === "participant", allow_spot_payment: data.allowSpotPayment,
      fee_tiers: data.isPaid ? data.feeTiers : [], early_bird_until: data.isPaid ? data.earlyBirdUntil : null,
      groups_enabled: data.groupsEnabled && !certificateOnly, group_max_size: data.groupMaxSize, group_switch_allowed: data.groupSwitchAllowed, group_lock_at: data.groupLockAt,
    };
    const res = data.id
      ? await scope.supabaseAdmin.from("events").update(row).eq("id", data.id).select("id,slug").single()
      : await scope.supabaseAdmin.from("events").insert({ ...row, event_level: newLevel }).select("id,slug").single();
    if (res.error) return { ok: false as const, message: res.error.code === "23505" ? "That web address is already used by another event." : "Could not save the event." };
    await scope.supabaseAdmin.from("audit_logs").insert({ action: data.id ? "event_updated" : "event_created", event_id: res.data.id, organization_id: data.organizationId, performed_by: context.userId, metadata: { title: data.title } });
    let linkFailed = false;
    if (!certificateOnly && isOnlineEvent(data.eventType) && (data.meetingUrl !== undefined || data.joinNote !== undefined || data.recordingUrl !== undefined)) {
      const online = await scope.supabaseAdmin.from("event_online_settings").upsert({ event_id: res.data.id, ...(data.meetingUrl !== undefined ? { meeting_url: meetingLink(data.meetingUrl) } : {}), ...(data.joinNote !== undefined ? { join_note: data.joinNote || null } : {}), ...(data.recordingUrl !== undefined ? { recording_url: meetingLink(data.recordingUrl) } : {}) });
      if (online.error) { console.error("online settings not saved", online.error); linkFailed = true; }
    }
    let feesUpdated = 0;
    if (data.id) {
      // Unpaid attendees follow the new event fee; paid and exempt records stay as they are.
      const fees = await loadEventFees(scope, data.id);
      const { data: pend } = await scope.supabaseAdmin.from("participants").select("id,payment_status,fee_category,fee_due_inr").eq("event_id", data.id).eq("payment_status", "pending").limit(5000);
      const ups = pendingFeeUpdates(pend ?? [], fees);
      const groups = new Map<string, string[]>();
      for (const u of ups) { const k = `${u.payment_status}|${u.fee_due_inr}`; groups.set(k, [...(groups.get(k) ?? []), u.id]); }
      for (const [k, ids] of groups) {
        const [status, due] = k.split("|");
        const { count } = await scope.supabaseAdmin.from("participants").update({ payment_status: status ?? "pending", fee_due_inr: Number(due) }, { count: "exact" }).in("id", ids).eq("payment_status", "pending");
        feesUpdated += count ?? 0;
      }
      if (feesUpdated) await scope.supabaseAdmin.from("audit_logs").insert({ action: "pending_fees_synced", event_id: data.id, organization_id: data.organizationId, performed_by: context.userId, metadata: { updated: feesUpdated } });
    }
    return { ok: true as const, id: res.data.id, slug: res.data.slug, feesUpdated, linkFailed };
  });

async function notifyParticipants(scope: Awaited<ReturnType<typeof getScope>>, eventId: string, eventTitle: string, origin: string, participantId?: string) {
  const { sendCertificateReadyEmail } = await import("./mail.server");
  let q = scope.supabaseAdmin.from("participants").select("id,email,name_english,certificate_id").eq("event_id", eventId).eq("checkin_status", true).eq("certificate_enabled", true).neq("payment_status", "pending");
  q = participantId ? q.eq("id", participantId) : q.is("certificate_ready_notified_at", null);
  const { data } = await q.limit(2000);
  let sent = 0, failed = 0;
  for (const p of data ?? []) {
    if (!p.email) continue;
    const ok = await sendCertificateReadyEmail({ email: p.email, name: p.name_english, eventTitle, registrationId: p.certificate_id, origin });
    if (ok) { sent++; await scope.supabaseAdmin.from("participants").update({ certificate_ready_notified_at: new Date().toISOString() }).eq("id", p.id); }
    else failed++;
  }
  return { sent, failed };
}

export const completeEventAndNotify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), origin: z.string().url().max(200), notify: z.boolean().default(true) }).parse(input))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context);
    const ev = await scope.supabaseAdmin.from("events").select("id,title,organization_id").eq("id", data.eventId).maybeSingle();
    if (!ev.data || !canManageOrg(scope, ev.data.organization_id)) return { ok: false as const, message: "You cannot manage this event." };
    await scope.supabaseAdmin.from("events").update({ is_completed: true, is_registration_open: false }).eq("id", data.eventId);
    if (!data.notify) return { ok: true as const, sent: 0, failed: 0 };
    const r = await notifyParticipants(scope, data.eventId, ev.data.title, data.origin);
    await scope.supabaseAdmin.from("audit_logs").insert({ action: "certificate_ready_notified", event_id: data.eventId, organization_id: ev.data.organization_id, performed_by: context.userId, metadata: r });
    return { ok: true as const, ...r };
  });

export const resendCertificateReady = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid(), origin: z.string().url().max(200) }).parse(input))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context);
    const p = await scope.supabaseAdmin.from("participants").select("event_id,events!inner(title,organization_id,is_completed)").eq("id", data.participantId).maybeSingle();
    if (!p.data || !canManageOrg(scope, p.data.events.organization_id)) return { ok: false as const, message: "Not permitted." };
    if (!p.data.events.is_completed) return { ok: false as const, message: "Mark the event completed first." };
    const r = await notifyParticipants(scope, p.data.event_id, p.data.events.title, data.origin, data.participantId);
    await scope.supabaseAdmin.from("audit_logs").insert({ action: "certificate_ready_resent", event_id: p.data.event_id, organization_id: p.data.events.organization_id, performed_by: context.userId, metadata: { participantId: data.participantId, ...r } });
    return r.sent ? { ok: true as const } : { ok: false as const, message: "Email could not be sent (attendee must be checked in)." };
  });

const copySchema = z.object({
  kind: z.enum(["description", "rules", "invite", "citation"]),
  keywords: z.string().trim().min(3).max(1500),
  eventTitle: z.string().max(200).default(""),
  audience: z.string().max(60).default(""),
  organizationId: z.string().uuid(),
  languages: z.array(z.enum(LANGUAGE_CODES)).min(1).max(MAX_LANGUAGES).optional(),
});
const aiCost = { description: 5, rules: 3, invite: 3, citation: 3 } as const;

export const generateEventPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(async (input) => (await import("./event-planning")).plannerBrief.parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "Only event organizers can plan events." };
    const cost = aiCost.description;
    const { data: org } = await scope.supabaseAdmin.from("organizations").select("name,preferred_languages,wallet_balance_credits").eq("id", data.organizationId).maybeSingle();
    if (!org || org.wallet_balance_credits < cost) return { ok: false as const, message: `This uses ${cost} credits. Please recharge the wallet.` };
    const { data: ps } = await scope.supabaseAdmin.from("platform_settings").select("default_languages").eq("id", "global_config").maybeSingle();
    const languages = resolveLanguages(org.preferred_languages, ps?.default_languages);
    const { planningPrompt, normalizePlan } = await import("./event-planning");
    const { streamResponse } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({ model: "openai/gpt-6-astra", reasoning: { effort: "low" }, input: planningPrompt(data, languages), text: { format: { type: "json_object" } } });
      let out = ""; let completed = false;
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") out += ev.delta;
        if (ev.type === "response.completed") completed = true;
      }
      if (!completed) return { ok: false as const, message: "The plan was incomplete. Your existing fields have not changed." };
      const plan = normalizePlan(JSON.parse(out), data, languages);
      if (!plan.event.title || !Object.keys(plan.descriptions).length) return { ok: false as const, message: "The plan was incomplete. Please try again." };
      await (await import("./ai-service.server")).recordAiService("Event planner", "available");
      const { data: balance, error } = await scope.supabaseAdmin.rpc("adjust_wallet", { _org: data.organizationId, _credits: -cost, _reason: "AI event planner" });
      if (error) return { ok: false as const, message: "Not enough credits in the wallet. Please recharge." };
      return { ok: true as const, ...plan, cost, balance };
    } catch (error) {
      return (await import("./ai-service.server")).aiServiceFailure("Event planner", error);
    }
  });

export const generateEventCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => copySchema.parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "Only event organizers can use the writing assistant." };
    const cost = aiCost[data.kind];
    const { data: org } = await scope.supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", data.organizationId).maybeSingle();
    if (!org || org.wallet_balance_credits < cost) return { ok: false as const, message: `This uses ${cost} credits, but the wallet has ${org?.wallet_balance_credits ?? 0}. Please recharge the wallet.` };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Event writing", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const langs = data.languages?.length ? data.languages : FALLBACK_LANGUAGES;
    const langList = langs.map((c) => `"${c}" = ${langInfo(c).name} (written in its native script)`).join(", ");
    const tasks = {
      description: `Write an engaging event description in each of these languages: ${langList}. Each version 90-140 words, natural and fluent (not word-for-word), plain text paragraphs. Return JSON whose keys are exactly these language codes: ${JSON.stringify(Object.fromEntries(langs.map((c) => [c, "string"])))}.`,
      rules: 'Write clear, formal rules and guidelines for attendees (entry timing, ID, QR badge at the gate, conduct, certificate eligibility requires check-in). Return JSON {"text": string} with 6-9 short numbered lines.',
      invite: 'Write a friendly WhatsApp invitation message with a few emojis, under 80 words, ending with the placeholder {link}. Return JSON {"text": string}.',
      citation: 'Write one formal certificate citation line (max 25 words) for the given recipient category. You may use the placeholders {event} and {organization}. Return JSON {"text": string}.',
    } as const;
    const prompt = `${tasks[data.kind]}\nEvent: ${data.eventTitle || "(untitled)"}\n${data.audience ? `Recipient category: ${data.audience}\n` : ""}Organizer notes: ${data.keywords}\nReturn only the JSON object.`;
    const res = await (await import("./ai-service.server")).observedAiFetch("Event writing", "https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({ model: "openai/gpt-6-astra", stream: true, store: false, reasoning: { effort: "low" }, instructions: "You are a professional event copywriter for Indian institutions. Be accurate; never invent dates, prices or names not given.", input: prompt }),
    });
    if (!res.ok || !res.body) {
      console.error("AI copy failed", res.status);
      const message = AI_UNAVAILABLE;
      return { ok: false as const, message };
    }
    const output = await (await import("./ai-service.server")).observedResponseText("Event writing", res);
    if (!output.ok) return output;
    const out = output.text;
    const match = out.match(/\{[\s\S]*\}/);
    try {
      const parsed = JSON.parse(match?.[0] ?? "") as Record<string, unknown>;
      const descriptions: Record<string, string> = {};
      if (data.kind === "description") for (const c of langs) if (typeof parsed[c] === "string") descriptions[c] = parsed[c] as string;
      await (await import("./ai-service.server")).recordAiService("Event writing", "available");
      const { data: balance, error: chargeError } = await scope.supabaseAdmin.rpc("adjust_wallet", { _org: data.organizationId, _credits: -cost, _reason: `AI writing assistant: ${data.kind}` });
      if (chargeError) return { ok: false as const, message: "Not enough credits in the wallet. Please recharge." };
      return { ok: true as const, cost, balance: balance as number, descriptions, text: typeof parsed["text"] === "string" ? parsed["text"] as string : "" };
    } catch { return { ok: false as const, message: "The assistant's answer was incomplete. Please try again." }; }
  });

const importRow = z.object({
  name: z.string().trim().min(2).max(120),
  nameLocal: z.string().trim().max(120).nullable(),
  mobile: rosterMobile,
  email: rosterEmail,
  organization: z.string().trim().max(160).nullable(),
  designation: z.string().trim().max(120).nullable(),
  guardianName: z.string().trim().max(120).nullable().optional(),
  userType: z.enum(["student", "professional", "delegate", "volunteer"]),
  role: z.enum(ROLE_IDS).optional(),
  roleDetail: z.string().trim().max(200).nullable().optional(),
  certificateEnabled: z.boolean().optional(),
  fee: z.object({ category: z.string().trim().max(60).nullable(), status: z.enum(["pending", "paid", "exempt"]) }).optional(),
  // Paper details found in the same sheet row: the person is added as a presenter and the paper appears under Papers.
  paper: z.object({ title: z.string().trim().min(5).max(300), titleAwaited: z.boolean().default(false), track: z.string().trim().max(120).default(""), presentationType: z.enum(["oral", "poster"]).default("oral"),
    abstractText: z.string().trim().max(6000).default(""), link: z.string().trim().max(500).regex(/^(https?:\/\/\S+)?$/).default(""),
    coAuthors: z.array(z.string().trim().min(2).max(120)).max(10).default([]) }).optional(),
});
const feeInput = z.object({ category: z.string().trim().max(60).nullable(), status: z.enum(["pending", "paid", "exempt"]) });

async function loadEventFees(scope: Awaited<ReturnType<typeof getScope>>, eventId: string) {
  const { data: e } = await scope.supabaseAdmin.from("events").select("is_paid,registration_fee_inr,fee_tiers,early_bird_until,event_page_content").eq("id", eventId).maybeSingle();
  return { isPaid: !!e?.is_paid, flatFee: Number(e?.registration_fee_inr ?? 0), tiers: (Array.isArray(e?.fee_tiers) ? e.fee_tiers : []) as FeeTier[], earlyBirdUntil: e?.early_bird_until ?? null, flatEarlyFee: ((e?.event_page_content ?? {}) as { early_fee_inr?: number | null }).early_fee_inr ?? null };
}

/** Fee setup for organizer forms (categories and current amounts). */
export const getEventFeeOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    await requireEventAccess(scope, data.eventId);
    return loadEventFees(scope, data.eventId);
  });

export const importParticipants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), rows: z.array(importRow).min(1).max(2000), markAttended: z.boolean().default(false), source: z.enum(["excel", "manual"]).default("excel") }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    if (!canManageOrg(scope, event.organization_id)) return { ok: false as const, message: "Only organizers can import attendees." };
    const fees = data.rows.some((r) => r.fee) ? await loadEventFees(scope, data.eventId) : null;
    const { data: existing, error: existingError } = await scope.supabaseAdmin.from("participants").select("id,mobile_number,email,checkin_status,name_english,organization_or_school").eq("event_id", data.eventId).limit(20000);
    if (existingError) return { ok: false as const, message: "Could not check the existing attendees. Please try again." };
    const byMobile = new Map((existing ?? []).filter((p) => p.mobile_number).map((p) => [p.mobile_number, p]));
    const byEmail = new Map((existing ?? []).filter((p) => p.email).map((p) => [p.email.toLowerCase(), p]));
    const seen = new Set<string>();
    const skippedNames: string[] = []; const toCheckIn: string[] = [];
    // A typed-in presenter with a paper title counts as a paper too.
    const paperOf = (r: (typeof data.rows)[number]) => r.paper ?? (r.role === "presenter" && r.roleDetail && r.roleDetail.length >= 5 ? { title: r.roleDetail, titleAwaited: false, track: "", presentationType: "oral" as const, abstractText: "", link: "", coAuthors: [] as string[] } : null);
    const papers: import("./paper-link.server").PersonPaper[] = [];
    const fresh = data.rows.filter((r) => {
      const match = (r.mobile ? byMobile.get(r.mobile) : undefined) ?? (r.email ? byEmail.get(r.email) : undefined);
      const keys = contactKeys(r);
      // Already in the list: the person is kept as they are, but a paper in this row is still added for them.
      const paper = match ? paperOf(r) : null;
      if (match && paper) papers.push({ participantId: match.id, name: match.name_english, email: match.email, mobile: match.mobile_number, affiliation: match.organization_or_school, ...paper, setRole: true });
      if (match || keys.some((key) => seen.has(key))) { skippedNames.push(r.name); if (match && !match.checkin_status) toCheckIn.push(match.id); return false; }
      keys.forEach((key) => seen.add(key)); return true;
    });
    const year = new Date().getUTCFullYear();
    const now = new Date().toISOString();
    const mode = data.markAttended ? await bulkAttendanceMode(scope, data.eventId) : null;
    const records = fresh.map((r) => {
      const b = new Uint8Array(5); crypto.getRandomValues(b);
      const token = Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").toUpperCase().slice(0, 9);
      let pay = {};
      if (r.fee && fees?.isPaid) {
        const pf = paymentFieldsFor(r.fee.status, feeFor({ ...fees, category: r.fee.category }).amount);
        pay = { ...pf, fee_category: r.fee.category || null, ...(pf.payment_status === "paid" ? { payment_mode: "offline", payment_collected_by: context.userId, payment_received_at: now } : {}) };
      }
      return { event_id: data.eventId, certificate_id: `CGM-${year}-${token}`, name_english: r.name, name_devanagari: r.nameLocal, mobile_number: r.mobile, email: r.email, organization_or_school: r.organization, designation_or_grade: r.designation, guardian_name: r.guardianName || null, user_type: r.userType, registration_source: data.source, participant_role: r.paper ? "presenter" : r.role ?? "participant", role_detail: r.paper ? (r.paper.titleAwaited ? null : r.paper.title.slice(0, 200)) : r.roleDetail || null, certificate_enabled: r.certificateEnabled ?? true, ...pay, ...(data.markAttended ? { checkin_status: true, checkin_timestamp: now, checkin_operator_id: context.userId, attendance_mode: mode } : {}) };
    });
    let added = 0;
    for (let i = 0; i < records.length; i += 500) {
      const { error, data: saved } = await scope.supabaseAdmin.from("participants").insert(records.slice(i, i + 500)).select("id,certificate_id");
      if (error) { console.error("import failed", error); return { ok: false as const, message: `Saved ${added} attendees, then the import stopped. Please try the rest again.` }; }
      added += saved?.length ?? 0;
      const ids = new Map((saved ?? []).map((p) => [p.certificate_id, p.id]));
      for (const [offset, r] of fresh.slice(i, i + 500).entries()) {
        const record = records[i + offset];
        const paper = paperOf(r); const id = record ? ids.get(record.certificate_id) : undefined;
        if (paper && id) papers.push({ participantId: id, name: r.name, email: r.email, mobile: r.mobile, affiliation: r.organization, ...paper });
      }
    }
    const paperCount = papers.length ? await (await import("./paper-link.server")).createPapersForPeople(scope.supabaseAdmin, data.eventId, papers) : 0;
    let markedExisting = 0;
    if (data.markAttended && toCheckIn.length) {
      const { count } = await scope.supabaseAdmin.from("participants").update({ checkin_status: true, checkin_timestamp: now, checkin_operator_id: context.userId, attendance_mode: mode }, { count: "exact" }).in("id", toCheckIn);
      markedExisting = count ?? 0;
    }
    const skipped = data.rows.length - fresh.length;
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, action: "participants_imported", performed_by: context.userId, metadata: { event_id: data.eventId, added, skipped, markAttended: data.markAttended, markedExisting, papers: paperCount } });
    return { ok: true as const, added, skipped, markedExisting, papers: paperCount, skippedNames: skippedNames.slice(0, 50),
      /** Only when one person was added, so the organiser can open their pass straight away. */
      certificateId: records.length === 1 && added === 1 ? records[0]?.certificate_id ?? null : null };
  });

export const updateParticipantByStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid(), name: z.string().trim().min(2).max(120), nameLocal: z.string().trim().max(120).nullable(), mobile: rosterMobile, email: rosterEmail, organization: z.string().trim().max(160).nullable(), designation: z.string().trim().max(120).nullable(), guardianName: z.string().trim().max(120).nullable().optional(), role: z.enum(ROLE_IDS).default("participant"), roleDetail: z.string().trim().max(200).nullable().default(null), certificateEnabled: z.boolean().default(true), fee: feeInput.optional() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { data: p } = await scope.supabaseAdmin.from("participants").select("id,event_id,certificate_id,name_english,name_devanagari,mobile_number,email,guardian_name,organization_or_school,designation_or_grade,certificate_issued_at,payment_status").eq("id", data.participantId).maybeSingle();
    if (!p) return { ok: false as const, message: "Participant not found." };
    const event = await requireEventAccess(scope, p.event_id);
    if (!canManageOrg(scope, event.organization_id)) return { ok: false as const, message: "Only organizers can edit attendees." };
    const { issuedEditProblem, issuedPersonalChanged } = await import("./issued-lock");
    const lockProblem = issuedEditProblem(!!p.certificate_issued_at, { name: p.name_english, mobile: p.mobile_number, email: p.email }, { name: data.name, mobile: data.mobile, email: data.email });
    if (lockProblem) return { ok: false as const, message: lockProblem };
    if (issuedPersonalChanged(!!p.certificate_issued_at, { guardianName: p.guardian_name, organization: p.organization_or_school, designation: p.designation_or_grade }, data))
      return { ok: false as const, message: "This certificate is already issued. Its guardian, organization and designation details cannot be changed." };
    const clashes = await Promise.all([
      ...(data.mobile ? [scope.supabaseAdmin.from("participants").select("id").eq("event_id", p.event_id).neq("id", p.id).eq("mobile_number", data.mobile).limit(1)] : []),
      ...(data.email ? [scope.supabaseAdmin.from("participants").select("id").eq("event_id", p.event_id).neq("id", p.id).eq("email", data.email).limit(1)] : []),
    ]);
    if (clashes.some((result) => result.error)) return { ok: false as const, message: "Could not check the contact details. Please try again." };
    if (clashes.some((result) => result.data?.length)) return { ok: false as const, message: "Another attendee in this event already uses this mobile or email." };
    const update: Database["public"]["Tables"]["participants"]["Update"] = { name_english: data.name, name_devanagari: data.nameLocal || null, mobile_number: data.mobile, email: data.email, organization_or_school: data.organization || null, designation_or_grade: data.designation || null, ...(data.guardianName === undefined ? {} : { guardian_name: data.guardianName || null }), participant_role: data.role, role_detail: data.roleDetail || null, certificate_enabled: data.certificateEnabled };
    if (data.fee) {
      const fees = await loadEventFees(scope, p.event_id);
      if (fees.isPaid) {
        const pf = paymentFieldsFor(data.fee.status, feeFor({ ...fees, category: data.fee.category }).amount);
        Object.assign(update, { ...pf, fee_category: data.fee.category || null });
        if (pf.payment_status === "paid" && p.payment_status !== "paid") Object.assign(update, { payment_mode: "offline", payment_collected_by: context.userId, payment_received_at: new Date().toISOString() });
      }
    }
    let reissued = false;
    const nameChanged = p.name_english !== data.name || (p.name_devanagari ?? "") !== (data.nameLocal ?? "");
    if (p.certificate_issued_at && nameChanged) {
      const key = process.env["CERGEMA_CERTIFICATE_SIGNING_KEY"];
      if (!key) return { ok: false as const, message: "Certificate signing is not set up, so the name cannot be changed now." };
      update.certificate_hash_sha256 = createHmac("sha256", key).update([p.certificate_id, data.name, data.nameLocal ?? "", p.event_id, p.certificate_issued_at].join("|")).digest("hex");
      reissued = true;
    }
    const { error } = await scope.supabaseAdmin.from("participants").update(update).eq("id", p.id);
    if (error) { console.error("participant edit failed", error); return { ok: false as const, message: "Could not save the changes. Please try again." }; }
    // Marked as a presenter with a paper title: the paper is listed under Papers (once), waiting for the author's file.
    if (data.role === "presenter" && data.roleDetail && data.roleDetail.length >= 5) {
      await (await import("./paper-link.server")).createPapersForPeople(scope.supabaseAdmin, p.event_id, [{ participantId: p.id, name: data.name, email: data.email, mobile: data.mobile, affiliation: data.organization, title: data.roleDetail }]);
    }
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: p.event_id, action: "participant_edited_by_staff", performed_by: context.userId, metadata: { participantId: p.id, from: { en: p.name_english, local: p.name_devanagari, mobile: p.mobile_number, email: p.email }, to: { en: data.name, local: data.nameLocal, mobile: data.mobile, email: data.email }, reissued } });
    return { ok: true as const, reissued };
  });

export const transliterateNames = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ language: z.enum(LANGUAGE_CODES), names: z.array(z.string().trim().min(1).max(120)).min(1).max(300) }).parse(input))
  .handler(async ({ data }) => {
    const { aiTransliterate } = await import("./transliterate.server");
    return aiTransliterate(data.language, data.names);
  });

const flyerCost = 5;
/** Copies one picture chosen from a public page into private storage. Only a real PNG / JPG / WebP under 2 MB is kept; every redirect hop is re-checked. */
async function copyPageImage(admin: SupabaseClient<Database>, url: string, folder: "speakers" | "partners" | "logos", orgId: string): Promise<string | null> {
  const { imageKind } = await import("./event-intake");
  const store = async (bytes: Uint8Array) => {
    const type = imageKind(bytes);
    if (!type || bytes.length > 2 * 1024 * 1024 || bytes.length < 1500) return null;
    const path = `${folder}/${orgId}/${crypto.randomUUID()}.${type === "image/jpeg" ? "jpg" : type.split("/")[1]}`;
    const up = await admin.storage.from("certificate-assets").upload(path, bytes, { contentType: type });
    return up.error ? null : `asset:${path}`;
  };
  try {
    if (url.startsWith("data:")) return await store(new Uint8Array(Buffer.from(url.slice(url.indexOf(",") + 1), "base64")));
    const { fetchLinkedPicture } = await import("./picture-link.server");
    const picture = await fetchLinkedPicture(url, 2 * 1024 * 1024);
    return picture.ok ? await store(picture.bytes) : null;
  } catch { /* unreachable picture: simply skipped */ }
  return null;
}
/** Fetches a public page (or a PDF brochure link) for the event reader; every redirect hop is re-checked. */
async function fetchEventPage(input: string): Promise<{ ok: true; kind: "text"; text: string; url: string; images: PageImage[] } | { ok: true; kind: "pdf"; base64: string; url: string } | { ok: false; message: string }> {
  const { checkPageUrl, htmlToText, pageImages } = await import("./event-intake");
  const fail = { ok: false as const, message: "That page could not be opened. Please check the link, or upload the brochure instead." };
  let next = input;
  for (let hop = 0; hop < 4; hop++) {
    const checked = checkPageUrl(next);
    if (!checked.ok) return hop === 0 ? checked : fail;
    let res: Response;
    try { res = await fetch(checked.url, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (compatible; Utsara event reader)", Accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5" } }); } catch { return fail; }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location"); if (!loc) return fail;
      try { next = new URL(loc, checked.url).toString(); } catch { return fail; }
      continue;
    }
    if (!res.ok) return fail;
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (type.includes("pdf")) {
      if (bytes.length > 5 * 1024 * 1024) return { ok: false, message: "That PDF is over 5 MB. Please upload a smaller brochure." };
      let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { ok: true, kind: "pdf", base64: btoa(bin), url: checked.url };
    }
    if (!type.includes("html") && !type.startsWith("text/")) return { ok: false, message: "That link is not a web page or PDF. Please upload the brochure instead." };
    if (bytes.length > 6 * 1024 * 1024) return { ok: false, message: "That page is too large to read. Please upload the brochure instead." };
    const html = new TextDecoder().decode(bytes);
    const text = htmlToText(html);
    if (text.length < 200) return { ok: false, message: "That page shows too little text to read. Please upload the brochure instead." };
    return { ok: true, kind: "text", text, url: checked.url, images: pageImages(html, checked.url) };
  }
  return fail;
}

export const extractEventFromFlyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    organizationId: z.string().uuid(),
    source: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("file"), fileName: z.string().max(200), contentType: z.enum(["application/pdf", "image/png", "image/jpeg", "image/webp"]), base64: z.string().min(10).max(8_000_000) }),
      z.object({ kind: z.literal("url"), url: z.string().trim().min(4).max(500) }),
    ]),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "Only event organizers can scan flyers." };
    const { data: org } = await scope.supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", data.organizationId).maybeSingle();
    if (!org || org.wallet_balance_credits < flyerCost) return { ok: false as const, message: `This uses ${flyerCost} credits, but the wallet has ${org?.wallet_balance_credits ?? 0}. Please recharge the wallet.` };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Event brochure reader", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const { INTAKE_PROMPT, normalizeIntake, imagePrompt, intakeImagePicks } = await import("./event-intake");
    let images: PageImage[] = [];
    const prompt = `${INTAKE_PROMPT}\nToday is ${new Date().toISOString().slice(0, 10)}; when a date has no year, use its next occurrence.`;
    const pdfPart = (name: string, b64: string) => ({ type: "input_file", filename: name, file_data: `data:application/pdf;base64,${b64}` });
    let content: unknown[];
    if (data.source.kind === "file") {
      const s = data.source;
      content = [{ type: "input_text", text: prompt }, s.contentType === "application/pdf" ? pdfPart(s.fileName || "flyer.pdf", s.base64) : { type: "input_image", image_url: `data:${s.contentType};base64,${s.base64}` }];
    } else {
      const page = await fetchEventPage(data.source.url);
      if (!page.ok) return { ok: false as const, message: page.message };
      content = page.kind === "pdf" ? [{ type: "input_text", text: prompt }, pdfPart("brochure.pdf", page.base64)] : [{ type: "input_text", text: `${prompt}\n\nWEB PAGE (${page.url}):\n${page.text}${page.images.length ? imagePrompt(page.images) : ""}` }];
      if (page.kind === "text") images = page.images;
    }
    const res = await (await import("./ai-service.server")).observedAiFetch("Event brochure reader", "https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({ model: "openai/gpt-6-astra", stream: true, store: false, reasoning: { effort: "low" }, input: [{ role: "user", content }] }),
    });
    if (!res.ok || !res.body) {
      console.error("Flyer read failed", res.status);
      const message = AI_UNAVAILABLE;
      return { ok: false as const, message };
    }
    const output = await (await import("./ai-service.server")).observedResponseText("Event brochure reader", res);
    if (!output.ok) return output;
    const out = output.text;
    try {
      const parsed: unknown = JSON.parse(out.match(/\{[\s\S]*\}/)?.[0] ?? "");
      const result = normalizeIntake(parsed);
      if (!result.title && !result.startDate) return { ok: false as const, message: "No event details were found there. Please try the brochure or another link." };
      await (await import("./ai-service.server")).recordAiService("Event brochure reader", "available");
      const { data: balance, error } = await scope.supabaseAdmin.rpc("adjust_wallet", { _org: data.organizationId, _credits: -flyerCost, _reason: "AI flyer reader" });
      if (error) return { ok: false as const, message: "Not enough credits in the wallet. Please recharge." };
      // Pictures the AI matched on the page are copied into our own storage; a picture that cannot be fetched is just left out.
      let logoRef: string | null = null; let pictures: Record<string, string> = {};
      if (images.length) {
        const picks = intakeImagePicks(parsed, images.length); const admin = scope.supabaseAdmin; const org = data.organizationId;
        const grab = (i: number | undefined, folder: "speakers" | "partners" | "logos") => { const im = i === undefined ? undefined : images[i]; return im ? copyPageImage(admin, im.url, folder, org) : Promise.resolve(null); };
        const withPhoto = result.speakers.filter((sp) => sp.name in picks.speakers).slice(0, 12);
        const withLogo = result.partners.filter((pt) => pt.name in picks.partners).slice(0, 4);
        const [photos, logos, mainLogo] = await Promise.all([
          Promise.all(withPhoto.map((sp) => grab(picks.speakers[sp.name], "speakers"))),
          Promise.all(withLogo.map((pt) => grab(picks.partners[pt.name], "partners"))),
          grab(picks.logo ?? undefined, "logos"),
        ]);
        withPhoto.forEach((sp, i) => { sp.photo = photos[i] ?? null; });
        withLogo.forEach((pt, i) => { pt.logoUrl = logos[i] ?? null; });
        logoRef = mainLogo;
        const { signRefsBatch } = await import("./template-assets.server");
        pictures = await signRefsBatch(admin, [...photos, ...logos, mainLogo]);
      }
      return { ok: true as const, cost: flyerCost, balance: balance as number, event: result, pictures, logoRef };
    } catch { return { ok: false as const, message: "This could not be understood. Please try a clearer file or another link." }; }
  });

// ---------- Event cover images ----------
const coverCost = 5;
async function storeCover(scope: Awaited<ReturnType<typeof getScope>>, orgId: string, bytes: Uint8Array, contentType: string) {
  const ext = contentType.split("/")[1] === "jpeg" ? "jpg" : contentType.split("/")[1];
  const path = `covers/${orgId}/${crypto.randomUUID()}.${ext}`;
  const up = await scope.supabaseAdmin.storage.from("certificate-assets").upload(path, bytes, { contentType });
  if (up.error) return null;
  const signed = await scope.supabaseAdmin.storage.from("certificate-assets").createSignedUrl(path, 3600);
  return { ref: `asset:${path}`, url: signed.data?.signedUrl ?? "" };
}

export const uploadEventCover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), contentType: z.enum(["image/png", "image/jpeg", "image/webp"]), base64: z.string().max(7_000_000) }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "You cannot manage this organization's events." };
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 5 * 1024 * 1024) return { ok: false as const, message: "The picture must be under 5 MB." };
    const r = await storeCover(scope, data.organizationId, bytes, data.contentType);
    if (!r) return { ok: false as const, message: "The picture could not be uploaded." };
    return { ok: true as const, ...r };
  });

/** Copies the picture behind a web link into our own storage, so the cover stays even if the other site removes it. */
export const copyEventCoverFromLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), link: z.string().trim().min(1).max(2000) }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "You cannot manage this organization's events." };
    const { fetchLinkedPicture } = await import("./picture-link.server");
    const picture = await fetchLinkedPicture(data.link, 5 * 1024 * 1024, 15000);
    if (!picture.ok) return picture;
    const r = await storeCover(scope, data.organizationId, picture.bytes, picture.type);
    if (!r) return { ok: false as const, message: "The picture could not be saved. Please try again." };
    return { ok: true as const, ...r };
  });

export const generateEventCover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), details: z.string().trim().min(3).max(1500), colours: aiColours }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "Only event organizers can make banners." };
    const { data: org } = await scope.supabaseAdmin.from("organizations").select("wallet_balance_credits").eq("id", data.organizationId).maybeSingle();
    if (!org || org.wallet_balance_credits < coverCost) return { ok: false as const, message: `This uses ${coverCost} credits, but the wallet has ${org?.wallet_balance_credits ?? 0}. Please recharge the wallet.` };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Event cover", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const prompt = `Create a professional, wide 16:9 event cover banner photograph/illustration for this event. Modern, high quality, suitable as a website header. The whole picture is in sharp focus and evenly detailed from edge to edge: no blurred, faded or empty side. Do NOT include any written text, letters, logos or watermarks.${bannerColourLine(data.colours)}\n${data.details}`;
    const res = await (await import("./ai-service.server")).observedAiFetch("Event cover", "https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "google/gemini-2.5-flash-image", messages: [{ role: "user", content: prompt }], modalities: ["image", "text"], image_config: { aspect_ratio: "16:9" } }),
    });
    if (!res.ok) {
      console.error("AI cover failed", res.status);
      return { ok: false as const, message: AI_UNAVAILABLE };
    }
    const json = await res.json().catch(() => null) as any;
    const url: string | undefined = json?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    const m = url?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!m) return { ok: false as const, message: "The banner could not be made. Please try again." };
    const contentType = m[1]; const imageData = m[2];
    if (!contentType || !imageData) return { ok: false as const, message: AI_UNAVAILABLE };
    const type = ["image/png", "image/jpeg", "image/webp"].includes(contentType) ? contentType : "image/png";
    await (await import("./ai-service.server")).recordAiService("Event cover", "available");
    const stored = await storeCover(scope, data.organizationId, Buffer.from(imageData, "base64"), type);
    if (!stored) return { ok: false as const, message: "The banner could not be saved." };
    const { data: balance, error } = await scope.supabaseAdmin.rpc("adjust_wallet", { _org: data.organizationId, _credits: -coverCost, _reason: "AI cover banner" });
    if (error) return { ok: false as const, message: "Not enough credits in the wallet. Please recharge." };
    return { ok: true as const, cost: coverCost, balance: balance as number, ...stored };
  });

/** Make a logo picked up from the organizer's own web page the organization's main logo. Only pictures saved for that organization are accepted. */
export const applyIntakeLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ organizationId: z.string().uuid(), ref: z.string().regex(/^asset:logos\/[\w\-./]+$/).max(300) }).parse(input))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId) || !data.ref.startsWith(`asset:logos/${data.organizationId}/`)) return { ok: false as const, message: "You cannot change this organization's logo." };
    const { error } = await scope.supabaseAdmin.from("organizations").update({ logo_url: data.ref }).eq("id", data.organizationId);
    if (error) return { ok: false as const, message: "The logo could not be saved." };
    await scope.supabaseAdmin.from("audit_logs").insert({ action: "organization_logo_updated", organization_id: data.organizationId, performed_by: context.userId, metadata: { source: "event page" } });
    return { ok: true as const };
  });

/** Upload a sponsor / co-host logo or a speaker photo for an event (stored privately, signed when shown). */
export const uploadPartnerLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ organizationId: z.string().uuid(), contentType: z.enum(["image/png", "image/jpeg", "image/webp"]), base64: z.string().max(2_800_000), kind: z.enum(["partner", "speaker"]).default("partner") }).parse(input))
  .handler(async ({ context, data }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "You cannot manage this organization." };
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 2 * 1024 * 1024) return { ok: false as const, message: "Pictures must be under 2 MB." };
    const path = `${data.kind}s/${data.organizationId}/${crypto.randomUUID()}.${data.contentType.split("/")[1]}`;
    const up = await scope.supabaseAdmin.storage.from("certificate-assets").upload(path, bytes, { contentType: data.contentType });
    if (up.error) return { ok: false as const, message: "The picture could not be uploaded." };
    const signed = await scope.supabaseAdmin.storage.from("certificate-assets").createSignedUrl(path, 3600);
    return { ok: true as const, ref: `asset:${path}`, url: signed.data?.signedUrl ?? "" };
  });

/** Imports a partner logo once; only our private asset reference is saved, never the source URL. */
export const copyPartnerLogoFromLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), link: z.string().trim().min(1).max(2000) }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    if (!canManageOrg(scope, data.organizationId)) return { ok: false as const, message: "You cannot manage this organization." };
    const { fetchLinkedPicture } = await import("./picture-link.server");
    const picture = await fetchLinkedPicture(data.link, 2 * 1024 * 1024);
    if (!picture.ok) return picture;
    const path = `partners/${data.organizationId}/${crypto.randomUUID()}.${picture.type.split("/")[1]}`;
    const assets = scope.supabaseAdmin.storage.from("certificate-assets");
    const up = await assets.upload(path, picture.bytes, { contentType: picture.type });
    if (up.error) return { ok: false as const, message: "The logo could not be saved. Please try again or upload it instead." };
    const signed = await assets.createSignedUrl(path, 3600);
    if (signed.error || !signed.data?.signedUrl) {
      await assets.remove([path]);
      return { ok: false as const, message: "The logo preview could not be opened. Please try again." };
    }
    return { ok: true as const, ref: `asset:${path}`, url: signed.data.signedUrl };
  });

// ---------- Entry pass: attendee photo + manual check-in ----------
export const uploadParticipantPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ participantId: z.string().uuid(), contentType: z.enum(["image/png", "image/jpeg", "image/webp"]), base64: z.string().max(2_800_000) }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { data: p } = await scope.supabaseAdmin.from("participants").select("id,event_id").eq("id", data.participantId).maybeSingle();
    if (!p) return { ok: false as const, message: "Participant not found." };
    const event = await requireEventAccess(scope, p.event_id);
    if (!canManageOrg(scope, event.organization_id)) return { ok: false as const, message: "Only organizers can add photos." };
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 2 * 1024 * 1024) return { ok: false as const, message: "The photo must be under 2 MB." };
    const path = `photos/${event.organization_id}/${p.id}-${crypto.randomUUID()}.${data.contentType.split("/")[1]}`;
    const up = await scope.supabaseAdmin.storage.from("certificate-assets").upload(path, bytes, { contentType: data.contentType });
    if (up.error) return { ok: false as const, message: "The photo could not be uploaded." };
    await scope.supabaseAdmin.from("participants").update({ photo_url: `asset:${path}` }).eq("id", p.id);
    return { ok: true as const };
  });

export const removeParticipantPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ participantId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { data: p } = await scope.supabaseAdmin.from("participants").select("id,event_id").eq("id", data.participantId).maybeSingle();
    if (!p) return { ok: false as const, message: "Participant not found." };
    const event = await requireEventAccess(scope, p.event_id);
    if (!canManageOrg(scope, event.organization_id)) return { ok: false as const, message: "Only organizers can remove photos." };
    await scope.supabaseAdmin.from("participants").update({ photo_url: null }).eq("id", p.id);
    return { ok: true as const };
  });

export const manualCheckIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ participantId: z.string().uuid(), online: z.boolean().default(false) }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { data: p } = await scope.supabaseAdmin.from("participants").select("id,event_id,name_english,checkin_status,events!inner(event_type)").eq("id", data.participantId).maybeSingle();
    if (!p) return { ok: false as const, message: "Participant not found." };
    const event = await requireEventAccess(scope, p.event_id);
    if (p.checkin_status) return { ok: false as const, message: `${p.name_english} is already ${data.online ? "marked as attended" : "checked in"}.` };
    if (data.online && !isOnlineEvent(p.events.event_type)) return { ok: false as const, message: "This is not an online event." };
    const { error } = await scope.supabaseAdmin.from("participants").update({ checkin_status: true, checkin_timestamp: new Date().toISOString(), checkin_operator_id: context.userId, attendance_mode: data.online ? "online" : null }).eq("id", p.id).eq("checkin_status", false);
    if (error) return { ok: false as const, message: "Could not mark attendance. Please try again." };
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: p.event_id, action: "manual_checkin", performed_by: context.userId, metadata: { participantId: p.id, online: data.online } });
    return { ok: true as const, message: data.online ? `${p.name_english} marked present online.` : `${p.name_english} checked in.` };
  });

/** Organizer takes back an online attendance (someone who opened the link but did not attend), before a certificate is issued. */
export const undoOnlineAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ participantId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { data: p } = await scope.supabaseAdmin.from("participants").select("id,event_id,name_english,certificate_issued_at").eq("id", data.participantId).maybeSingle();
    if (!p) return { ok: false as const, message: "Participant not found." };
    const event = await requireEventAccess(scope, p.event_id);
    if (!canManageOrg(scope, event.organization_id)) return { ok: false as const, message: "Only organizers can remove attendance." };
    if (p.certificate_issued_at) return { ok: false as const, message: `The certificate of ${p.name_english} is already issued, so attendance cannot be removed.` };
    const { data: undone, error } = await scope.supabaseAdmin.from("participants").update({ checkin_status: false, checkin_timestamp: null, checkin_operator_id: null, attendance_mode: null })
      .eq("id", p.id).eq("attendance_mode", "online").is("certificate_issued_at", null).select("id");
    if (error || !undone.length) return { ok: false as const, message: "Could not remove attendance. Please refresh and try again." };
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: p.event_id, action: "online_attendance_removed", performed_by: context.userId, metadata: { participantId: p.id } });
    return { ok: true as const, message: `Online attendance of ${p.name_english} removed.` };
  });

/** People marked in bulk count as online only when the whole event is online; a hybrid event cannot tell. */
async function bulkAttendanceMode(scope: Awaited<ReturnType<typeof getScope>>, eventId: string) {
  const { data } = await scope.supabaseAdmin.from("events").select("event_type").eq("id", eventId).maybeSingle();
  return data?.event_type === "virtual" ? "online" : null;
}

/** Mark every not-yet-checked-in attendee of an event as attended (online events). Safe to repeat: only new ones change. */
export const markAllAttended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    const mode = await bulkAttendanceMode(scope, data.eventId);
    const { count, error } = await scope.supabaseAdmin.from("participants").update({ checkin_status: true, checkin_timestamp: new Date().toISOString(), checkin_operator_id: context.userId, attendance_mode: mode }, { count: "exact" }).eq("event_id", data.eventId).eq("checkin_status", false);
    if (error) return { ok: false as const, message: "Could not mark attendance." };
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: data.eventId, action: "bulk_checkin", performed_by: context.userId, metadata: { count: count ?? 0 } });
    return { ok: true as const, count: count ?? 0, message: count ? `${count} attendee${count === 1 ? "" : "s"} marked as attended.` : "Everyone is already marked as attended." };
  });

/** Counter volunteer collected the pending fee (cash/UPI) — mark paid and check in together. */
export const collectFeeAndCheckIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), certificateId: z.string().min(3).max(24), mode: z.enum(["cash", "upi"]).default("cash") }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    const { data: p } = await scope.supabaseAdmin.from("participants").select("id,name_english,payment_status,fee_due_inr,checkin_status,checkin_timestamp").eq("event_id", data.eventId).eq("certificate_id", data.certificateId.toUpperCase()).maybeSingle();
    if (!p) return { ok: false as const, message: "Pass not found for this event." };
    const now = new Date().toISOString();
    const amount = Number(p.fee_due_inr ?? 0);
    const update: Record<string, unknown> = {};
    if (p.payment_status !== "paid") Object.assign(update, { payment_status: "paid", payment_mode: data.mode, amount_paid_inr: amount, payment_collected_by: context.userId, payment_received_at: now });
    if (!p.checkin_status) Object.assign(update, { checkin_status: true, checkin_timestamp: now, checkin_operator_id: context.userId });
    if (Object.keys(update).length) {
      const { error } = await scope.supabaseAdmin.from("participants").update(update as never).eq("id", p.id);
      if (error) { console.error("fee collect failed", error); return { ok: false as const, message: "Could not save. Please try again." }; }
      await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: data.eventId, action: "fee_collected_at_gate", performed_by: context.userId, metadata: { participantId: p.id, amount, mode: data.mode } });
    }
    return { ok: true as const, amount, checkedInAt: p.checkin_timestamp ?? now, message: `₹${amount} received from ${p.name_english}. Entry approved.` };
  });

/** Counter desk: register a walk-in, record the fee, and check them in at once. Any staff on the event may use it. */
export const spotRegister = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    eventId: z.string().uuid(),
    name: z.string().trim().min(2).max(120),
    mobile: z.string().regex(/^\+[1-9]\d{7,14}$/),
    email: z.string().trim().toLowerCase().email().max(200).nullable(),
    organization: z.string().trim().max(160).nullable(),
    category: z.string().trim().max(60).nullable(),
    payment: z.enum(["cash", "upi", "exempt", "pending"]),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    const { data: dup } = await scope.supabaseAdmin.from("participants").select("certificate_id,name_english").eq("event_id", data.eventId).or(data.email ? `mobile_number.eq.${data.mobile},email.eq.${data.email}` : `mobile_number.eq.${data.mobile}`).limit(1).maybeSingle();
    if (dup) return { ok: false as const, message: `Already registered: ${dup.name_english} (${dup.certificate_id}). Scan or type this badge ID instead.` };
    const fees = await loadEventFees(scope, data.eventId);
    if (fees.isPaid && fees.tiers.length && !fees.tiers.some((t) => t.name === data.category)) return { ok: false as const, message: "Please choose a fee category." };
    const due = fees.isPaid ? feeFor({ ...fees, category: data.category }).amount : 0;
    const now = new Date().toISOString();
    const b = new Uint8Array(5); crypto.getRandomValues(b);
    const certificateId = `CGM-${new Date().getUTCFullYear()}-${Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").toUpperCase().slice(0, 9)}`;
    const choice = data.payment === "exempt" ? "exempt" : data.payment === "pending" ? "pending" : "paid";
    const pf = fees.isPaid ? paymentFieldsFor(choice, due) : {};
    const paid = (pf as { payment_status?: string }).payment_status === "paid";
    const checkIn = data.payment !== "pending" || due <= 0;
    const { error } = await scope.supabaseAdmin.from("participants").insert({
      event_id: data.eventId, certificate_id: certificateId, name_english: data.name, mobile_number: data.mobile,
      email: data.email ?? `${data.mobile.replace("+", "")}@spot.cergema.local`, organization_or_school: data.organization,
      user_type: "delegate", registration_source: "manual", is_spot_registration: true, participant_role: "participant",
      ...pf, fee_category: fees.isPaid ? data.category : null,
      ...(paid ? { payment_mode: data.payment, payment_collected_by: context.userId, payment_received_at: now } : {}),
      ...(checkIn ? { checkin_status: true, checkin_timestamp: now, checkin_operator_id: context.userId } : {}),
    } as never);
    if (error) { console.error("spot register failed", error); return { ok: false as const, message: "Could not register. Please try again." }; }
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: data.eventId, action: "spot_registration", performed_by: context.userId, metadata: { certificateId, amount: paid ? due : 0, payment: data.payment } });
    return { ok: true as const, certificateId, checkedIn: checkIn, checkedInAt: now, amount: paid ? due : 0, feeDue: checkIn ? 0 : due, complimentary: data.payment === "exempt" };
  });

export const getEventReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(scope.supabaseAdmin);
    const { data: event } = await scope.supabaseAdmin.from("events")
      .select("id,title,slug,event_type,start_date,end_date,venue_name,description_bilingual,event_page_content,is_paid,is_published,is_registration_open,is_completed,certificate_only,event_level,organization_id,organizations(name,tier),event_online_settings(meeting_url)")
      .eq("id", data.eventId).maybeSingle();
    if (!event || (!scope.platformAdmin && !scope.organizationIds.includes(event.organization_id))) throw new Error("Event access is not permitted.");
    const { data: ps, error } = await scope.supabaseAdmin.from("participants")
      .select("name_english,mobile_number,email,certificate_id,fee_category,participant_role,registration_source,is_spot_registration,payment_status,payment_mode,fee_due_inr,amount_paid_inr,payment_collected_by,payment_received_at,payment_reference,checkin_status,checkin_timestamp,attendance_mode,created_at,certificate_issued_at")
      .eq("event_id", data.eventId).order("name_english");
    if (error) throw new Error("The report could not be loaded.");
    const rows = ps.map((p) => ({
      name: p.name_english, mobile: p.mobile_number, email: p.email, certificateId: p.certificate_id,
      category: p.fee_category, role: p.participant_role ?? "participant", spot: Boolean(p.is_spot_registration),
      paymentStatus: p.payment_status, paymentMode: p.payment_mode, feeDue: Number(p.fee_due_inr ?? 0), amountPaid: Number(p.amount_paid_inr ?? 0),
      collectedBy: p.payment_collected_by, paidAt: p.payment_received_at, reference: p.payment_reference,
      checkedIn: Boolean(p.checkin_status), checkedInAt: p.checkin_timestamp, attendedOnline: Boolean(p.checkin_status) && p.attendance_mode === "online", registeredAt: p.created_at, certificateIssued: Boolean(p.certificate_issued_at),
    }));
    const ids = [...new Set(rows.flatMap((r) => r.collectedBy ? [r.collectedBy] : []))].slice(0, 50);
    const collectors: Record<string, string> = {};
    const [collectorResult, quota, designs, team, paymentTotals] = await Promise.all([
      ids.length ? scope.supabaseAdmin.rpc("event_report_collectors", { _event_id: event.id, _user_ids: ids }) : Promise.resolve({ data: [], error: null }),
      orgQuotaStatus(scope.supabaseAdmin, event.organization_id, event.id, Boolean(event.certificate_only)),
      scope.supabaseAdmin.from("certificate_templates").select("id").eq("event_id", event.id).limit(1),
      scope.supabaseAdmin.from("user_roles").select("user_id").eq("organization_id", event.organization_id).limit(50),
      scope.supabaseAdmin.rpc("event_payment_totals", { _event_id: event.id }),
    ]);
    if (paymentTotals.error) throw new Error("Payment totals could not be loaded.");
    // Only the "What next" list uses these; if one fails to load, its step counts as done rather than nagging wrongly.
    if (designs.error || team.error) console.error("Event setup could not be read", designs.error ?? team.error);
    const page = (event.event_page_content ?? {}) as { schedule?: unknown; speakers?: unknown };
    const filled = (v: unknown) => Array.isArray(v) && v.length > 0;
    const setup: EventSetup = {
      details: detailsReady({ descriptions: event.description_bilingual, venue: event.venue_name, meetingUrl: event.event_online_settings?.meeting_url ?? null, virtual: event.event_type === "virtual" }),
      program: filled(page.schedule) || filled(page.speakers),
      design: Boolean(designs.error) || designs.data!.length > 0,
      names: ps.length > 0,
      webRegistration: ps.some((p) => p.registration_source === "web"),
      gateStaff: Boolean(team.error) || new Set(team.data!.map((r) => r.user_id)).size > 1,
    };
    if (collectorResult.error) console.error("Report collectors could not be loaded", collectorResult.error);
    for (const id of ids) collectors[id] = "Staff member";
    for (const collector of collectorResult.data ?? []) collectors[collector.user_id] = collector.email ?? "Staff member";
    return {
      event: { id: event.id, title: event.title, slug: event.slug, startDate: event.start_date, endDate: event.end_date, venue: event.venue_name ?? "", isPaid: Boolean(event.is_paid), published: event.is_published, registrationOpen: event.is_registration_open, completed: event.is_completed, certificateOnly: Boolean(event.certificate_only), level: event.event_level === "conference_pro" ? "conference_pro" as const : "standard" as const, organizationId: event.organization_id, organizationName: event.organizations?.name ?? "Organization", tier: String(event.organizations?.tier ?? "free_community") },
      setup, virtual: event.event_type === "virtual", canInvite: canInviteTeam(event.organizations?.tier, scope.platformAdmin),
      canEmbed: scope.platformAdmin || ["institutional_pro", "enterprise"].includes(String(event.organizations?.tier ?? "")),
      quota,
      rows, collectors, cancelledCollected: Number(paymentTotals.data?.[0]?.cancelled_collected ?? 0), cancelledCount: Number(paymentTotals.data?.[0]?.cancelled_count ?? 0),
    };
  });

/** Email a fee reminder only to attendees whose fee is still unpaid. */
export const sendFeeReminders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ eventId: z.string().uuid(), origin: z.string().url().max(200), participantId: z.string().uuid().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const scope = await getScope(context);
    const event = await requireEventAccess(scope, data.eventId);
    const { needsFeeReminder } = await import("./fee-reminder");
    const { sendFeeReminderEmail } = await import("./mail.server");
    const ev = await scope.supabaseAdmin.from("events").select("title,online_fee_on_top,event_payout_settings(gateway_fee_percent,platform_fee_percent)").eq("id", data.eventId).single();
    const rates = ev.data?.online_fee_on_top ? (await (await import("./online-fee.server")).rateReader(scope.supabaseAdmin))(ev.data) : null;
    let q = scope.supabaseAdmin.from("participants").select("id,email,name_english,certificate_id,payment_status,fee_due_inr").eq("event_id", data.eventId).eq("payment_status", "pending");
    if (data.participantId) q = q.eq("id", data.participantId);
    const { data: rows } = await q.limit(2000);
    let sent = 0, failed = 0;
    for (const p of (rows ?? []).filter(needsFeeReminder)) {
      if (!p.email) continue;
      const ok = await sendFeeReminderEmail({ email: p.email, name: p.name_english, eventTitle: ev.data?.title ?? "your event", registrationId: p.certificate_id, amount: Number(p.fee_due_inr), convenienceFee: rates ? splitFee(Number(p.fee_due_inr), rates, true).convenienceFee : 0, origin: data.origin });
      if (ok) sent++; else failed++;
    }
    await scope.supabaseAdmin.from("audit_logs").insert({ organization_id: event.organization_id, event_id: data.eventId, action: "fee_reminder_sent", performed_by: context.userId, metadata: { sent, failed, participantId: data.participantId ?? null } });
    if (!sent && !failed) return { ok: true as const, message: "No one has an unpaid fee — no reminder sent." };
    return { ok: failed === 0, message: `Fee reminder emailed to ${sent} unpaid attendee${sent === 1 ? "" : "s"}${failed ? `; ${failed} could not be sent` : ""}.` };
  });
