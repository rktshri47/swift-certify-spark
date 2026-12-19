import { createHmac, timingSafeEqual } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { canCreateWorkspace, workspaceAllowance } from "./workspace-limits";
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_PER_WINDOW = 4;
const mobileSchema = z.string().trim().regex(/^[6-9]\d{9}$/);

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "org";
const hmac = (key: string, v: string) => createHmac("sha256", key).update(v).digest("hex");
const maskMobile = (m: string) => `${m.slice(0, 2)}••••••${m.slice(-2)}`;

/** The signed-in user's saved contact number (masked), so later workspaces can reuse it. */
export const getMyWorkspaceContact = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("staff_contacts").select("mobile_number").eq("user_id", context.userId).maybeSingle();
    return { savedMobileHint: data?.mobile_number ? maskMobile(data.mobile_number) : null };
  });

/** Sends a one-time code to a new mobile number (SMS, with the same code by email as backup). */
export const sendWorkspaceOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ mobile: mobileSchema }))
  .handler(async ({ data, context }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Mobile verification is not available right now." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const digest = hmac(pepper, `wsmobile:${context.userId}:${data.mobile}`);
    const { count } = await supabaseAdmin.from("otp_challenges").select("id", { count: "exact", head: true })
      .eq("user_id", context.userId).eq("purpose", "workspace_mobile")
      .gte("created_at", new Date(Date.now() - OTP_WINDOW_MS).toISOString());
    if ((count ?? 0) >= MAX_OTP_PER_WINDOW) return { ok: false as const, message: "Too many codes requested. Please wait 15 minutes." };

    const v = new Uint32Array(1); crypto.getRandomValues(v);
    const code = String((v[0] ?? 0) % 10000).padStart(4, "0");
    const challengeId = crypto.randomUUID();
    // Save the challenge first so a code is never sent that the app cannot accept.
    const { error } = await supabaseAdmin.from("otp_challenges").insert({
      id: challengeId, user_id: context.userId, purpose: "workspace_mobile", contact_digest: digest,
      otp_digest: hmac(pepper, `${challengeId}:${context.userId}:${code}`),
      expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(), mobile_dispatched: false, email_dispatched: false,
    });
    if (error) return { ok: false as const, message: "The code could not be prepared. Please try again." };
    const { sendOtpSms } = await import("./sms.server");
    const smsOk = await sendOtpSms(data.mobile, code);
    const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    let emailOk = false;
    if (email) {
      const { sendEmail } = await import("./mail.server");
      emailOk = await sendEmail(email, "Your CerGeMA mobile verification code",
        `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Confirm your mobile number</h1><p>Use this code to confirm the mobile number ending in ${data.mobile.slice(-2)} for your new workspace:</p><p style="font-size:36px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. Do not share it.</p></div>`).catch(() => false);
    }
    if (!smsOk && !emailOk) {
      await supabaseAdmin.from("otp_challenges").delete().eq("id", challengeId);
      return { ok: false as const, message: "We could not send the code. Please try again shortly." };
    }
    await supabaseAdmin.from("otp_challenges").update({ mobile_dispatched: smsOk, email_dispatched: emailOk }).eq("id", challengeId);
    return { ok: true as const, challengeId, sentBySms: smsOk, sentByEmail: emailOk };
  });

/** Lets any signed-in user start their own free organizer workspace and become its admin. */
export const createMyWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.union([
    z.object({ name: z.string().trim().min(2).max(120), useSaved: z.literal(true) }),
    z.object({ name: z.string().trim().min(2).max(120), mobile: mobileSchema, challengeId: z.string().uuid(), code: z.string().regex(/^\d{4}$/) }),
  ]))
  .handler(async ({ data, context }) => {
    const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    if (!email) return { ok: false as const, message: "Your account needs an email address first." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: contact } = await supabaseAdmin.from("staff_contacts").select("user_id,mobile_number").eq("user_id", context.userId).maybeSingle();
    let mobile: string;
    if ("useSaved" in data) {
      if (!contact?.mobile_number) return { ok: false as const, message: "Please add and confirm a mobile number." };
      mobile = contact.mobile_number;
    } else {
      const pepper = process.env["CERGEMA_OTP_PEPPER"];
      if (!pepper) return { ok: false as const, message: "Mobile verification is not available right now." };
      const { data: ch } = await supabaseAdmin.from("otp_challenges")
        .select("id,otp_digest,contact_digest,expires_at,attempt_count,consumed_at")
        .eq("id", data.challengeId).eq("user_id", context.userId).eq("purpose", "workspace_mobile").maybeSingle();
      if (!ch || ch.consumed_at || new Date(ch.expires_at).getTime() <= Date.now() || ch.attempt_count >= 5
        || ch.contact_digest !== hmac(pepper, `wsmobile:${context.userId}:${data.mobile}`)) {
        return { ok: false as const, message: "This code is invalid or expired. Request a new code." };
      }
      const a = Buffer.from(ch.otp_digest, "hex"); const b = Buffer.from(hmac(pepper, `${ch.id}:${context.userId}:${data.code}`), "hex");
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        await supabaseAdmin.from("otp_challenges").update({ attempt_count: ch.attempt_count + 1 }).eq("id", ch.id);
        return { ok: false as const, message: "The code is incorrect." };
      }
      await supabaseAdmin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", ch.id);
      mobile = data.mobile;
    }

    const { data: roleRows } = await supabaseAdmin.from("user_roles").select("role,organization_id")
      .eq("user_id", context.userId);
    const isPlatformAdmin = (roleRows ?? []).some((r) => r.role === "platform_admin");
    const ownedIds = (roleRows ?? []).filter((r) => r.role === "org_admin" && r.organization_id).map((r) => r.organization_id as string);
    let ownedTiers: string[] = [];
    if (ownedIds.length) {
      const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(supabaseAdmin);
      const { data: owned } = await supabaseAdmin.from("organizations").select("tier").in("id", ownedIds);
      ownedTiers = (owned ?? []).map((o) => o.tier as string);
    }
    if (!canCreateWorkspace(ownedTiers, isPlatformAdmin)) {
      return { ok: false as const, message: "Your current plan includes " + workspaceAllowance(ownedTiers) + " workspace(s). Upgrade to Institutional Pro to add more branches (up to 3), or Enterprise for unlimited." };
    }

    const slug = `${slugify(data.name)}-${crypto.randomUUID().slice(0, 6)}`;
    const { data: org, error } = await supabaseAdmin.from("organizations")
      .insert({ name: data.name, slug, primary_email: email, primary_mobile: mobile, tier: "free_community" })
      .select("id").single();
    if (error || !org) return { ok: false as const, message: "Your workspace could not be created. Please try again." };

    const { error: roleErr } = await supabaseAdmin.from("user_roles")
      .insert({ user_id: context.userId, organization_id: org.id, role: "org_admin" });
    if (roleErr) return { ok: false as const, message: "Your workspace could not be created. Please try again." };

    // The first confirmed number becomes the user's saved contact; other numbers stay with their own workspace.
    if (!contact) {
      await supabaseAdmin.from("staff_contacts").insert({ user_id: context.userId, mobile_number: mobile, is_active: true });
    }

    await supabaseAdmin.from("audit_logs").insert({
      organization_id: org.id, action: "workspace_self_created", performed_by: context.userId,
      metadata: { name: data.name, mobileVerified: !("useSaved" in data) },
    });

    // Welcome AI credits: only on the user's first workspace, ever.
    let welcomeCredits = 0;
    const { count: prior } = await supabaseAdmin.from("audit_logs").select("id", { count: "exact", head: true })
      .eq("performed_by", context.userId).eq("action", "welcome_credits_granted");
    if (ownedIds.length === 0 && (prior ?? 0) === 0) {
      const { data: st } = await supabaseAdmin.from("platform_settings").select("default_welcome_ai_credits").eq("id", "global_config").maybeSingle();
      const amount = st?.default_welcome_ai_credits ?? 0;
      if (amount > 0) {
        const { error: wErr } = await supabaseAdmin.rpc("adjust_wallet", { _org: org.id, _credits: amount, _reason: "Welcome AI credits" });
        if (!wErr) {
          welcomeCredits = amount;
          await supabaseAdmin.from("audit_logs").insert({
            organization_id: org.id, action: "welcome_credits_granted", performed_by: context.userId, metadata: { credits: amount },
          });
        }
      }
    }
    return { ok: true as const, organizationId: org.id, welcomeCredits };
  });

/** Workspaces the signed-in user runs, with their events and registration counts. */
export const getMyHostedWorkspaces = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase.from("user_roles").select("role,organization_id")
      .eq("user_id", context.userId).in("role", ["org_admin", "event_manager"]);
    const orgIds = [...new Set((roles ?? []).map((r) => r.organization_id).filter((x): x is string => !!x))];
    if (orgIds.length === 0) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { settleExpiredPlans } = await import("./plan.server"); await settleExpiredPlans(supabaseAdmin);
    const { planValidity } = await import("./plan-validity");
    const [{ data: orgs }, { data: events }] = await Promise.all([
      supabaseAdmin.from("organizations").select("id,name,tier,paid_event_passes,conference_passes,plan_started_at,plan_expires_at,lapsed_tier").in("id", orgIds),
      supabaseAdmin.from("events").select("id,organization_id,title,slug,start_date,end_date,is_published,is_completed,certificate_only")
        .in("organization_id", orgIds).order("start_date", { ascending: false }).limit(100),
    ]);
    const evIds = (events ?? []).map((e) => e.id);
    const counts = new Map<string, number>();
    if (evIds.length) {
      // Counted in the database: fetching every row was slow and silently stopped at the row cap.
      const { data: rows, error } = await supabaseAdmin.rpc("event_participant_counts", { _event_ids: evIds });
      if (error) console.error("event_participant_counts failed", error.message);
      for (const r of rows ?? []) counts.set(r.event_id, Number(r.registrations));
    }
    return (orgs ?? []).map((o) => ({
      id: o.id, name: o.name, tier: o.tier, plan: planValidity(o), passes: o.paid_event_passes ?? 0, conferencePasses: o.conference_passes ?? 0,
      canEdit: (roles ?? []).some((r) => r.role === "org_admin" && r.organization_id === o.id),
      events: (events ?? []).filter((e) => e.organization_id === o.id).map((e) => ({
        id: e.id, title: e.title, slug: e.slug, startDate: e.start_date, endDate: (e as any).end_date as string | null,
        isPublished: e.is_published, isCompleted: e.is_completed, certificateOnly: Boolean(e.certificate_only), registrations: counts.get(e.id) ?? 0,
      })),
    }));
  });
