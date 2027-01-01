import { createHmac, timingSafeEqual } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import { EVENT_OVER, isEventOver } from "@/lib/event-dates";
import { feeFor, type FeeTier } from "./event-fees";
import { z } from "zod";
import { codeEmail } from "@/lib/code-email";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_RESENDS = 3;

const registrationSchema = z.object({
  eventId: z.string().uuid(),
  nameEnglish: z.string().trim().min(2).max(120),
  nameLocal: z.string().trim().max(120).optional(),
  mobile: z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, "Enter a mobile number with country code."),
  email: z.string().trim().email().max(200),
  organization: z.string().trim().max(160).optional(),
  feeCategory: z.string().trim().max(80).optional(),
  /** From a group invite link. */
  groupToken: z.string().max(100).optional(),
});

const challengeSchema = z.object({
  registrationId: z.string().uuid(),
  challengeId: z.string().uuid(),
});

function createCode() {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String((values[0] ?? 0) % 10000).padStart(4, "0");
}

function digestCode(code: string, challengeId: string, registrationId: string, pepper: string) {
  return createHmac("sha256", pepper).update(`${challengeId}:${registrationId}:${code}`).digest("hex");
}

function contactDigest(email: string, mobile: string, pepper: string) {
  return createHmac("sha256", pepper).update(`${email.toLowerCase()}:${mobile}`).digest("hex");
}

function maskEmail(email: string) {
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 2)}${"•".repeat(Math.max(2, name.length - 2))}@${domain}`;
}

function maskMobile(mobile: string) {
  return `${"•".repeat(Math.max(4, mobile.length - 4))}${mobile.slice(-4)}`;
}

async function emailBadge(email: string, name: string, eventTitle: string, certificateId: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const brevoKey = process.env["BREVO_API_KEY"];
  if (!lovableKey || !brevoKey) return false;
  const QRCode = (await import("qrcode")).default;
  const qr = await QRCode.toDataURL(certificateId, { margin: 1, width: 240 });
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const res = await fetch("https://connector-gateway.lovable.dev/brevo/smtp/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": brevoKey },
    body: JSON.stringify({
      sender: { name: "Utsara", email: "cergema.support@gmail.com" }, to: [{ email }],
      replyTo: { email: "help@mangalhands.com", name: "Utsara" },
      subject: `Your badge for ${eventTitle}`,
      htmlContent: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">You're registered, ${esc(name)}</h1><p>Event: <b>${esc(eventTitle)}</b></p><p>Your Registration ID:</p><p style="font-size:26px;font-weight:700;letter-spacing:2px;font-family:monospace">${certificateId}</p><p>Show this QR code at the entry gate:</p><img alt="Badge QR" src="cid:badge.png" width="200" height="200"/><p style="color:#555;font-size:13px">After the event we will email you when your certificate is ready. You can then download it on the Certificates page using this Registration ID or this email address. Keep this email safe.</p></div>`,
      attachment: [{ name: "badge.png", content: qr.split(",")[1] }],
    }),
  });
  if (!res.ok) console.error("Badge email failed", { status: res.status });
  return res.ok;
}

async function deliverCode(email: string, mobile: string, code: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const brevoKey = process.env["BREVO_API_KEY"];
  if (!lovableKey || !brevoKey) return false;
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": brevoKey,
  };
  const [emailResponse, mobileResponse] = await Promise.all([
    fetch("https://connector-gateway.lovable.dev/brevo/smtp/email", {
      method: "POST",
      headers,
      body: JSON.stringify({
        sender: { name: "Utsara", email: "cergema.support@gmail.com" },
        replyTo: { email: "help@mangalhands.com", name: "Utsara" },
        to: [{ email }],
        subject: "Confirm your Utsara registration",
        htmlContent: codeEmail({ title: "Confirm your registration", line: "Use this code to confirm your Utsara event registration:", code }),
      }),
    }),
    (await import("./sms.server")).sendOtpSms(mobile, code).then((ok) => ({ ok, status: ok ? 200 : 502 })),
  ]);
  // Email is required; SMS (MSG91) is a parallel convenience channel.
  if (!mobileResponse.ok) console.warn("Registration SMS delivery failed");
  if (!emailResponse.ok) {
    console.error("Registration OTP email delivery failed", { emailStatus: emailResponse.status, mobileStatus: mobileResponse.status });
    return false;
  }
  return true;
}

async function eventNameLanguage(eventId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("certificate_templates").select("canvas_schema").eq("event_id", eventId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const { parseLayout } = await import("./certificate-template");
  const layout = parseLayout(row?.canvas_schema);
  const { langInfo } = await import("./languages");
  return { mode: layout.nameMode, language: layout.nameLanguage, languageName: langInfo(layout.nameLanguage).name };
}

export const getRegistrationNameLanguage = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => eventNameLanguage(data.eventId));

export const suggestLocalName = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), name: z.string().trim().min(2).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const info = await eventNameLanguage(data.eventId);
    if (info.mode === "english_only" || info.language === "en") return { name: "" };
    const { aiTransliterate } = await import("./transliterate.server");
    const r = await aiTransliterate(info.language, [data.name]);
    return { name: r.ok ? r.names[0] ?? "" : "" };
  });

export const startRegistration = createServerFn({ method: "POST" })
  .inputValidator((input) => registrationSchema.parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Verification is not available right now." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const eventResult = await supabaseAdmin.from("events").select("start_date,end_date,is_registration_open,is_published,is_paid,registration_fee_inr,fee_tiers,early_bird_until,event_page_content").eq("id", data.eventId).maybeSingle();
    if (!eventResult.data?.is_published || !eventResult.data.is_registration_open) return { ok: false as const, message: "Registration is not open for this event." };
    const ev0 = eventResult.data;
    if (isEventOver(ev0.start_date, ev0.end_date)) return { ok: false as const, message: EVENT_OVER };
    const tiers = (Array.isArray(ev0.fee_tiers) ? ev0.fee_tiers : []) as FeeTier[];
    let feeCategory: string | null = null; let feeDue: number | null = null;
    // Category for slab fees is chosen later on the attendee's dashboard; flat fees are fixed now.
    if (ev0.is_paid) {
      if (tiers.length && data.feeCategory && tiers.some((t) => t.name === data.feeCategory)) feeCategory = data.feeCategory;
      if (!tiers.length || feeCategory) feeDue = feeFor({ flatFee: ev0.registration_fee_inr ?? 0, tiers, earlyBirdUntil: ev0.early_bird_until, flatEarlyFee: (ev0.event_page_content as { early_fee_inr?: number | null } | null)?.early_fee_inr ?? null, category: feeCategory }).amount;
    }
    const emailLike = data.email.toLowerCase().replace(/[%_\\]/g, "\\$&");
    const [byMobile, byEmail] = await Promise.all([
      supabaseAdmin.from("participants").select("id").eq("event_id", data.eventId).eq("mobile_number", data.mobile).limit(1),
      supabaseAdmin.from("participants").select("id").eq("event_id", data.eventId).ilike("email", emailLike).limit(1),
    ]);
    if (byMobile.data?.length || byEmail.data?.length) return { ok: false as const, alreadyRegistered: true as const, message: "You are already registered for this event. Please sign in with your email and password to see your pass, fee and next steps." };

    const existingPending = await supabaseAdmin.from("pending_registrations").select("id,expires_at").eq("event_id", data.eventId).eq("mobile_number", data.mobile).maybeSingle();
    if (existingPending.data) {
      if (new Date(existingPending.data.expires_at).getTime() > Date.now()) return { ok: false as const, message: "A verification is already pending for this mobile number. Use the code already sent." };
      await supabaseAdmin.from("pending_registrations").delete().eq("id", existingPending.data.id);
    }

    const wantedGroup = await (await import("./groups.server")).invitedGroupId(supabaseAdmin, data.groupToken, data.eventId);
    const registrationId = crypto.randomUUID();
    const challengeId = crypto.randomUUID();
    const code = createCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const { error: challengeError } = await supabaseAdmin.from("otp_challenges").insert({
      id: challengeId,
      event_id: data.eventId,
      purpose: "registration",
      contact_digest: contactDigest(data.email, data.mobile, pepper),
      otp_digest: digestCode(code, challengeId, registrationId, pepper),
      expires_at: expiresAt,
    });
    if (challengeError) return { ok: false as const, message: "Registration verification could not be started." };
    let localName = data.nameLocal || null;
    if (!localName) {
      try {
        const info = await eventNameLanguage(data.eventId);
        if (info.mode !== "english_only" && info.language !== "en") {
          const { aiTransliterate } = await import("./transliterate.server");
          const r = await aiTransliterate(info.language, [data.nameEnglish]);
          if (r.ok && r.names[0]) localName = r.names[0];
        }
      } catch (e) { console.error("auto local name failed", e); }
    }
    const { error: pendingError } = await supabaseAdmin.from("pending_registrations").insert({
      id: registrationId,
      event_id: data.eventId,
      challenge_id: challengeId,
      name_english: data.nameEnglish,
      name_devanagari: localName,
      mobile_number: data.mobile,
      email: data.email,
      organization_or_school: data.organization || null,
      fee_category: feeCategory,
      fee_due_inr: feeDue,
      wanted_group_id: wantedGroup,
      expires_at: expiresAt,
    });
    if (pendingError) {
      await supabaseAdmin.from("otp_challenges").delete().eq("id", challengeId);
      return { ok: false as const, message: "Registration verification could not be started." };
    }
    const delivered = await deliverCode(data.email, data.mobile, code);
    if (!delivered) {
      await supabaseAdmin.from("pending_registrations").delete().eq("id", registrationId);
      return { ok: false as const, message: "We could not deliver the code to both channels. Registration was not submitted." };
    }
    await supabaseAdmin.from("otp_challenges").update({ email_dispatched: true, mobile_dispatched: true }).eq("id", challengeId);
    return { ok: true as const, registrationId, challengeId, emailHint: maskEmail(data.email), mobileHint: maskMobile(data.mobile), expiresInSeconds: CODE_TTL_MS / 1000 };
  });

export const resendRegistrationOtp = createServerFn({ method: "POST" })
  .inputValidator((input) => challengeSchema.parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Verification is not available right now." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pending } = await supabaseAdmin.from("pending_registrations").select("email,mobile_number,resend_count,updated_at,expires_at").eq("id", data.registrationId).eq("challenge_id", data.challengeId).maybeSingle();
    if (!pending || new Date(pending.expires_at).getTime() <= Date.now()) return { ok: false as const, message: "This registration has expired. Start again." };
    if (pending.resend_count >= MAX_RESENDS) return { ok: false as const, message: "The resend limit has been reached. Wait for this registration to expire, then start again." };
    if (Date.now() - new Date(pending.updated_at).getTime() < RESEND_DELAY_MS) return { ok: false as const, message: "Please wait one minute before requesting another code." };
    const code = createCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const delivered = await deliverCode(pending.email, pending.mobile_number, code);
    if (!delivered) return { ok: false as const, message: "We could not deliver a new code to both channels." };
    const { error } = await supabaseAdmin.from("otp_challenges").update({ otp_digest: digestCode(code, data.challengeId, data.registrationId, pepper), expires_at: expiresAt, attempt_count: 0, consumed_at: null, email_dispatched: true, mobile_dispatched: true }).eq("id", data.challengeId).eq("purpose", "registration");
    if (error) return { ok: false as const, message: "The new code could not be activated." };
    await supabaseAdmin.from("pending_registrations").update({ resend_count: pending.resend_count + 1, expires_at: expiresAt }).eq("id", data.registrationId);
    return { ok: true as const, expiresInSeconds: CODE_TTL_MS / 1000 };
  });

export const verifyRegistrationOtp = createServerFn({ method: "POST" })
  .inputValidator((input) => challengeSchema.extend({ code: z.string().regex(/^\d{4}$/), password: z.string().min(6).max(72).optional() }).parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Verification is not available right now." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: pending }, { data: challenge }] = await Promise.all([
      supabaseAdmin.from("pending_registrations").select("*").eq("id", data.registrationId).eq("challenge_id", data.challengeId).maybeSingle(),
      supabaseAdmin.from("otp_challenges").select("id,otp_digest,expires_at,attempt_count,consumed_at,email_dispatched,mobile_dispatched").eq("id", data.challengeId).eq("purpose", "registration").maybeSingle(),
    ]);
    if (!pending || !challenge || challenge.consumed_at || new Date(challenge.expires_at).getTime() <= Date.now() || new Date(pending.expires_at).getTime() <= Date.now() || challenge.attempt_count >= 5 || !challenge.email_dispatched || !challenge.mobile_dispatched) return { ok: false as const, message: "This code is invalid or expired. Request a new code." };
    const expected = Buffer.from(challenge.otp_digest, "hex");
    const supplied = Buffer.from(digestCode(data.code, challenge.id, pending.id, pepper), "hex");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      await supabaseAdmin.from("otp_challenges").update({ attempt_count: challenge.attempt_count + 1 }).eq("id", challenge.id);
      return { ok: false as const, message: challenge.attempt_count >= 4 ? "Too many incorrect attempts. Request a new code." : "The code is incorrect." };
    }
    const ev = await supabaseAdmin.from("events").select("title,is_paid,start_date,end_date").eq("id", pending.event_id).maybeSingle();
    if (ev.data && isEventOver(ev.data.start_date, ev.data.end_date)) return { ok: false as const, message: EVENT_OVER };
    const tokenBytes = new Uint8Array(5);
    crypto.getRandomValues(tokenBytes);
    const token = Array.from(tokenBytes, (byte) => byte.toString(36).padStart(2, "0")).join("").toUpperCase().slice(0, 9);
    const feeOwed = (pending.fee_due_inr ?? 0) > 0 || (!!ev.data?.is_paid && pending.fee_due_inr == null);
    const { error: participantError } = await supabaseAdmin.from("participants").insert({
      event_id: pending.event_id,
      certificate_id: `CGM-${new Date().getUTCFullYear()}-${token}`,
      name_english: pending.name_english,
      name_devanagari: pending.name_devanagari,
      mobile_number: pending.mobile_number,
      email: pending.email,
      organization_or_school: pending.organization_or_school,
      fee_category: pending.fee_category,
      fee_due_inr: pending.fee_due_inr,
      // From an invite link: the database joins the group as soon as no fee is due.
      wanted_group_id: pending.wanted_group_id,
      payment_status: feeOwed ? "pending" : "not_required",
    });
    if (participantError?.code === "23505") return { ok: false as const, message: "This mobile number is already registered for the event." };
    if (participantError) return { ok: false as const, message: "Registration could not be completed. Please try again." };
    await supabaseAdmin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id).is("consumed_at", null);
    await supabaseAdmin.from("pending_registrations").delete().eq("id", pending.id);
    const certificateId = `CGM-${new Date().getUTCFullYear()}-${token}`;
    // The OTP just proved the email, so the account is created already confirmed.
    let account: "created" | "exists" | "none" = "none";
    if (data.password) {
      const created = await supabaseAdmin.auth.admin.createUser({ email: pending.email.toLowerCase(), password: data.password, email_confirm: true, user_metadata: { full_name: pending.name_english } });
      account = created.error ? "exists" : "created";
      if (created.error && !/already|registered|exists/i.test(created.error.message)) { console.error("account create failed", created.error.message); account = "none"; }
    }
    await emailBadge(pending.email, pending.name_english, ev.data?.title ?? "your event", certificateId);
    return { ok: true as const, certificateId, account, message: "Registration confirmed. Your badge ID has also been emailed to you." };
  });
function sessionEmail(claims: Record<string, unknown>) {
  return typeof claims["email"] === "string" ? claims["email"].toLowerCase() : "";
}

/** For a signed-in visitor: are they already registered for this event, and what details can prefill a 1-click registration. */
export const getMyEventRegistration = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const email = sessionEmail(context.claims);
    if (!email) return { registered: false as const, profile: null };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const like = email.replace(/[%_\\]/g, "\\$&");
    const { data: rows } = await supabaseAdmin.from("participants").select("event_id,certificate_id,email,name_english,mobile_number,organization_or_school,created_at")
      .ilike("email", like).order("created_at", { ascending: false }).limit(50);
    const mine = (rows ?? []).filter((r) => (r.email ?? "").toLowerCase() === email);
    const here = mine.find((r) => r.event_id === data.eventId);
    if (here) return { registered: true as const, registrationId: here.certificate_id, profile: null };
    const last = mine[0];
    const meta = (context.claims["user_metadata"] ?? {}) as { full_name?: string };
    return { registered: false as const, profile: { email, name: last?.name_english ?? meta.full_name ?? "", mobile: last?.mobile_number ?? "", organization: last?.organization_or_school ?? "" } };
  });

/** Signed-in 1-click registration: the account email is already verified, so no OTP or password is needed. */
export const expressRegister = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    eventId: z.string().uuid(),
    nameEnglish: z.string().trim().min(2).max(120),
    mobile: z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, "Enter a mobile number with country code."),
    organization: z.string().trim().max(160).optional(),
    groupToken: z.string().max(100).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const email = sessionEmail(context.claims);
    if (!email) return { ok: false as const, message: "Please sign in again." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ev } = await supabaseAdmin.from("events").select("title,start_date,end_date,is_registration_open,is_published,is_paid,registration_fee_inr,fee_tiers,early_bird_until,event_page_content").eq("id", data.eventId).maybeSingle();
    if (!ev?.is_published || !ev.is_registration_open) return { ok: false as const, message: "Registration is not open for this event." };
    if (isEventOver(ev.start_date, ev.end_date)) return { ok: false as const, message: EVENT_OVER };
    const like = email.replace(/[%_\\]/g, "\\$&");
    const [byMobile, byEmail] = await Promise.all([
      supabaseAdmin.from("participants").select("id").eq("event_id", data.eventId).eq("mobile_number", data.mobile).limit(1),
      supabaseAdmin.from("participants").select("id").eq("event_id", data.eventId).ilike("email", like).limit(1),
    ]);
    if (byMobile.data?.length || byEmail.data?.length) return { ok: false as const, already: true as const, message: "You are already registered for this event." };
    const tiers = (Array.isArray(ev.fee_tiers) ? ev.fee_tiers : []) as FeeTier[];
    const feeDue = ev.is_paid && !tiers.length ? feeFor({ flatFee: ev.registration_fee_inr ?? 0, tiers, earlyBirdUntil: ev.early_bird_until, flatEarlyFee: (ev.event_page_content as { early_fee_inr?: number | null } | null)?.early_fee_inr ?? null, category: null }).amount : null;
    const feeOwed = (feeDue ?? 0) > 0 || (!!ev.is_paid && feeDue == null);
    let localName: string | null = null;
    try {
      const info = await eventNameLanguage(data.eventId);
      if (info.mode !== "english_only" && info.language !== "en") {
        const { aiTransliterate } = await import("./transliterate.server");
        const r = await aiTransliterate(info.language, [data.nameEnglish]);
        if (r.ok && r.names[0]) localName = r.names[0];
      }
    } catch (e) { console.error("auto local name failed", e); }
    const tokenBytes = new Uint8Array(5); crypto.getRandomValues(tokenBytes);
    const token = Array.from(tokenBytes, (b) => b.toString(36).padStart(2, "0")).join("").toUpperCase().slice(0, 9);
    const certificateId = `CGM-${new Date().getUTCFullYear()}-${token}`;
    const { error } = await supabaseAdmin.from("participants").insert({
      event_id: data.eventId, certificate_id: certificateId, name_english: data.nameEnglish, name_devanagari: localName,
      mobile_number: data.mobile, email, organization_or_school: data.organization || null,
      wanted_group_id: await (await import("./groups.server")).invitedGroupId(supabaseAdmin, data.groupToken, data.eventId),
      fee_category: null, fee_due_inr: feeDue, payment_status: feeOwed ? "pending" : "not_required",
    });
    if (error?.code === "23505") return { ok: false as const, already: true as const, message: "You are already registered for this event." };
    if (error) return { ok: false as const, message: "Registration could not be completed. Please try again." };
    await emailBadge(email, data.nameEnglish, ev.title ?? "your event", certificateId);
    return { ok: true as const, certificateId };
  });
