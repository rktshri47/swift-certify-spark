import { createHmac, timingSafeEqual } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const CODE_TTL_MS = 10 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const GENERIC = "If these details match a registration, a 4-digit code has been emailed.";
const hmac = (key: string, value: string) => createHmac("sha256", key).update(value).digest("hex");

const lookup = z.object({
  registrationId: z.string().trim().min(8).max(24).transform((s) => s.toUpperCase()),
  email: z.string().trim().toLowerCase().email().max(200),
});

/** Step 1: send a code to the email already on file for this registration. */
export const startContactUpdate = createServerFn({ method: "POST" })
  .inputValidator((input) => lookup.parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "This service is temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const digest = hmac(pepper, `contact:${data.registrationId}:${data.email}`);
    const recent = await supabaseAdmin.from("otp_challenges").select("id", { count: "exact", head: true })
      .eq("contact_digest", digest).eq("purpose", "contact_update").gte("created_at", new Date(Date.now() - WINDOW_MS).toISOString());
    if ((recent.count ?? 0) >= 3) return { ok: false as const, message: "Too many codes requested. Please wait 15 minutes." };
    const p = await supabaseAdmin.from("participants").select("id,email,is_locked").eq("certificate_id", data.registrationId).maybeSingle();
    const known = !!p.data && p.data.email.toLowerCase() === data.email && !p.data.is_locked;
    const challengeId = crypto.randomUUID();
    const v = new Uint32Array(1); crypto.getRandomValues(v); const code = String((v[0] ?? 0) % 10000).padStart(4, "0");
    await supabaseAdmin.from("otp_challenges").insert({
      id: challengeId, contact_digest: digest, purpose: "contact_update",
      otp_digest: known ? hmac(pepper, `${challengeId}:${code}`) : hmac(pepper, crypto.randomUUID()),
      expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    });
    if (known) {
      const { sendEmail } = await import("./mail.server");
      const sent = await sendEmail(data.email, "Your CerGeMA contact update code",
        `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Update your mobile number</h1><p>Use this code to confirm the change for Registration ID <b>${data.registrationId}</b>:</p><p style="font-size:36px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. If you did not ask for this, ignore this email.</p></div>`);
      if (!sent) { await supabaseAdmin.from("otp_challenges").delete().eq("id", challengeId); return { ok: false as const, message: "We could not email the code. Please try again shortly." }; }
      await supabaseAdmin.from("otp_challenges").update({ email_dispatched: true }).eq("id", challengeId);
    }
    return { ok: true as const, challengeId, message: GENERIC };
  });

/** Step 2: verify the code and save the new mobile number. */
export const confirmContactUpdate = createServerFn({ method: "POST" })
  .inputValidator((input) => lookup.extend({
    challengeId: z.string().uuid(), code: z.string().regex(/^\d{4}$/),
    newMobile: z.string().trim().transform((s) => s.replace(/[\s-]/g, "")).transform((s) => (/^\d{10}$/.test(s) ? `+91${s}` : s)).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Enter a valid mobile number, e.g. +919876543210.")),
  }).parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "This service is temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const c = (await supabaseAdmin.from("otp_challenges").select("*").eq("id", data.challengeId).eq("purpose", "contact_update").maybeSingle()).data;
    if (!c || c.contact_digest !== hmac(pepper, `contact:${data.registrationId}:${data.email}`) || c.consumed_at || new Date(c.expires_at).getTime() < Date.now())
      return { ok: false as const, message: "This code has expired. Request a new one." };
    if (c.attempt_count >= 5) return { ok: false as const, message: "Too many wrong attempts. Request a new code." };
    const expected = Buffer.from(hmac(pepper, `${c.id}:${data.code}`)); const stored = Buffer.from(c.otp_digest);
    if (!c.email_dispatched || expected.length !== stored.length || !timingSafeEqual(expected, stored)) {
      await supabaseAdmin.from("otp_challenges").update({ attempt_count: c.attempt_count + 1 }).eq("id", c.id);
      return { ok: false as const, message: "That code is incorrect. Check the newest email and try again." };
    }
    const p = (await supabaseAdmin.from("participants").select("id,event_id,mobile_number,email,is_locked,events(organization_id)").eq("certificate_id", data.registrationId).maybeSingle()).data;
    if (!p || p.email.toLowerCase() !== data.email || p.is_locked) return { ok: false as const, message: "This registration can't be changed. Please contact the organizer." };
    if (p.mobile_number === data.newMobile) return { ok: false as const, message: "That is already the mobile number on file." };
    const { error } = await supabaseAdmin.from("participants").update({ mobile_number: data.newMobile }).eq("id", p.id);
    if (error?.code === "23505") return { ok: false as const, message: "This mobile number is already registered for the same event." };
    if (error) return { ok: false as const, message: "The number could not be updated. Please try again." };
    await supabaseAdmin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", c.id);
    await supabaseAdmin.from("audit_logs").insert({ organization_id: p.events?.organization_id ?? null, action: "participant_mobile_updated", metadata: { participant_id: p.id, old_last4: p.mobile_number.slice(-4), new_last4: data.newMobile.slice(-4) } });
    return { ok: true as const, message: "Your mobile number has been updated." };
  });
