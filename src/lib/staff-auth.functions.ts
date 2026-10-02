import { createHmac, timingSafeEqual } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type StaffRole = Database["public"]["Enums"]["app_role"];

const CODE_TTL_MS = 10 * 60 * 1000;
const VERIFIED_SESSION_MS = 12 * 60 * 60 * 1000;

async function getStaffIdentity(context: {
  supabase: SupabaseClient<Database>;
  userId: string;
  claims: { [key: string]: unknown };
}) {
  const [{ data: roles, error: rolesError }, { data: contact, error: contactError }] = await Promise.all([
    context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId),
    context.supabase.from("staff_contacts").select("mobile_number,is_active").eq("user_id", context.userId).maybeSingle(),
  ]);
  if (rolesError || contactError) throw new Error("Staff access could not be checked.");
  const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
  return { roles: roles ?? [], contact, email };
}

function digestCode(code: string, challengeId: string, userId: string, pepper: string) {
  return createHmac("sha256", pepper).update(`${challengeId}:${userId}:${code}`).digest("hex");
}

function maskEmail(email: string) {
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 2)}${"•".repeat(Math.max(2, name.length - 2))}@${domain}`;
}

function maskMobile(mobile: string) {
  return `${"•".repeat(Math.max(4, mobile.length - 4))}${mobile.slice(-4)}`;
}

export const getStaffAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await getStaffIdentity(context);
    const roles = identity.roles.map((entry: { role: StaffRole }) => entry.role);
    if (!identity.contact?.is_active || roles.length === 0 || !identity.email) {
      return { authorized: false as const, verified: false as const, roles: [] as StaffRole[] };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - VERIFIED_SESSION_MS).toISOString();
    const { data: verification } = await supabaseAdmin
      .from("otp_challenges")
      .select("id")
      .eq("user_id", context.userId)
      .eq("purpose", "staff_auth")
      .not("consumed_at", "is", null)
      .gte("consumed_at", since)
      .order("consumed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      authorized: true as const,
      verified: Boolean(verification),
      roles,
      emailHint: maskEmail(identity.email),
      mobileHint: maskMobile(identity.contact.mobile_number),
    };
  });

export const sendStaffOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await getStaffIdentity(context);
    if (!identity.contact?.is_active || identity.roles.length === 0 || !identity.email) {
      return { ok: false as const, message: "This account is not authorized for staff access." };
    }
    const lovableKey = process.env["LOVABLE_API_KEY"];
    const brevoKey = process.env["BREVO_API_KEY"];
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!lovableKey || !brevoKey || !pepper) {
      return { ok: false as const, message: "Email and mobile verification are not available right now." };
    }

    const challengeId = crypto.randomUUID();
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    const code = String((values[0] ?? 0) % 10000).padStart(4, "0");
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": brevoKey,
    };
    const emailRequest = fetch("https://connector-gateway.lovable.dev/brevo/smtp/email", {
      method: "POST",
      headers,
      body: JSON.stringify({
        sender: { name: "CerGeMA", email: "cergema.support@gmail.com" },
        to: [{ email: identity.email }],
        subject: "Your CerGeMA staff verification code",
        htmlContent: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:24px">Staff verification</h1><p>Use this code to access the CerGeMA staff workspace:</p><p style="font-size:36px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. Do not share it.</p></div>`,
      }),
    });
    const smsRequest = fetch("https://connector-gateway.lovable.dev/brevo/transactionalSMS/sms", {
      method: "POST",
      headers,
      body: JSON.stringify({
        sender: "CerGeMA",
        recipient: identity.contact.mobile_number,
        content: `Your CerGeMA staff verification code is ${code}. It expires in 10 minutes. Do not share it.`,
        type: "transactional",
      }),
    });
    const [emailResponse, smsResponse] = await Promise.all([emailRequest, smsRequest]);
    // Email-only mode: SMS is attempted but optional until SMS credits exist.
    if (!smsResponse.ok) console.warn("Staff SMS delivery failed", { smsStatus: smsResponse.status });
    if (!emailResponse.ok) {
      console.error("Staff OTP email delivery failed", { emailStatus: emailResponse.status, emailBody: await emailResponse.text() });
      return { ok: false as const, message: "We could not email the verification code. No code was activated." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const contactDigest = createHmac("sha256", pepper)
      .update(`${identity.email.toLowerCase()}:${identity.contact.mobile_number}`)
      .digest("hex");
    const { error } = await supabaseAdmin.from("otp_challenges").insert({
      id: challengeId,
      user_id: context.userId,
      purpose: "staff_auth",
      contact_digest: contactDigest,
      otp_digest: digestCode(code, challengeId, context.userId, pepper),
      expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
      email_dispatched: true,
      mobile_dispatched: true,
    });
    if (error) return { ok: false as const, message: "The verification code could not be activated. Please request another." };
    return { ok: true as const, challengeId, expiresInSeconds: CODE_TTL_MS / 1000 };
  });

export const verifyStaffOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{4}$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const identity = await getStaffIdentity(context);
    if (!identity.contact?.is_active || identity.roles.length === 0) {
      return { ok: false as const, message: "This account is not authorized for staff access." };
    }
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Verification is not available right now." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: challenge } = await supabaseAdmin.from("otp_challenges")
      .select("id,otp_digest,expires_at,attempt_count,consumed_at,email_dispatched,mobile_dispatched")
      .eq("id", data.challengeId)
      .eq("user_id", context.userId)
      .eq("purpose", "staff_auth")
      .maybeSingle();
    if (!challenge || challenge.consumed_at || new Date(challenge.expires_at).getTime() <= Date.now() || challenge.attempt_count >= 5 || !challenge.email_dispatched) {
      return { ok: false as const, message: "This code is invalid or expired. Request a new code." };
    }
    const expected = Buffer.from(challenge.otp_digest, "hex");
    const supplied = Buffer.from(digestCode(data.code, challenge.id, context.userId, pepper), "hex");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      await supabaseAdmin.from("otp_challenges").update({ attempt_count: challenge.attempt_count + 1 }).eq("id", challenge.id);
      return { ok: false as const, message: "The code is incorrect." };
    }
    const { error } = await supabaseAdmin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id).is("consumed_at", null);
    if (error) return { ok: false as const, message: "Verification could not be completed." };
    return { ok: true as const };
  });