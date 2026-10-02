import { createHmac, timingSafeEqual } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const CODE_TTL_MS = 10 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_CODES_PER_WINDOW = 3;
const GENERIC = "If the certificate ID and email match an eligible attendee, a code has been emailed.";

export type IssuedCertificate = {
  certificateId: string; nameEnglish: string; nameLocal: string | null;
  eventTitle: string; organizationName: string; hash: string; issuedAt: string;
};

function createCode() {
  const v = new Uint32Array(1); crypto.getRandomValues(v);
  return String((v[0] ?? 0) % 10000).padStart(4, "0");
}
const hmac = (key: string, value: string) => createHmac("sha256", key).update(value).digest("hex");
function maskEmail(email: string) {
  const [n = "", d = ""] = email.split("@");
  return `${n.slice(0, 2)}${"•".repeat(Math.max(2, n.length - 2))}@${d}`;
}

async function emailCode(email: string, code: string) {
  const lovableKey = process.env["LOVABLE_API_KEY"]; const brevoKey = process.env["BREVO_API_KEY"];
  if (!lovableKey || !brevoKey) return false;
  const res = await fetch("https://connector-gateway.lovable.dev/brevo/smtp/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": brevoKey },
    body: JSON.stringify({
      sender: { name: "CerGeMA", email: "cergema.support@gmail.com" }, to: [{ email }],
      subject: "Your CerGeMA certificate download code",
      htmlContent: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:24px">Download your certificate</h1><p>Use this code to open your CerGeMA certificate:</p><p style="font-size:36px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. Do not share it.</p></div>`,
    }),
  });
  if (!res.ok) console.error("Certificate OTP email failed", { status: res.status });
  return res.ok;
}

const idSchema = z.string().trim().min(8).max(24).transform((s) => s.toUpperCase());

export const startCertificateDownload = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ certificateId: idSchema, email: z.string().trim().email().max(200) }).parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Certificate downloads are temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const contact = hmac(pepper, `certificate:${email}:${data.certificateId}`);

    const recent = await supabaseAdmin.from("otp_challenges").select("id", { count: "exact", head: true })
      .eq("contact_digest", contact).eq("purpose", "certificate_download")
      .gte("created_at", new Date(Date.now() - WINDOW_MS).toISOString());
    if ((recent.count ?? 0) >= MAX_CODES_PER_WINDOW)
      return { ok: false as const, message: "Too many codes requested. Please wait 15 minutes and try again." };

    const p = await supabaseAdmin.from("participants")
      .select("id,email,checkin_status,event_id,events!inner(is_published)")
      .eq("certificate_id", data.certificateId).eq("events.is_published", true).maybeSingle();
    const eligible = !!p.data && (p.data.email ?? "").toLowerCase() === email && p.data.checkin_status;

    const challengeId = crypto.randomUUID();
    const code = createCode();
    await supabaseAdmin.from("otp_challenges").insert({
      id: challengeId, contact_digest: contact, purpose: "certificate_download",
      event_id: p.data?.event_id ?? null,
      otp_digest: eligible ? hmac(pepper, `${challengeId}:${data.certificateId}:${code}`) : hmac(pepper, crypto.randomUUID()),
      expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    });
    if (eligible) {
      const sent = await emailCode(email, code);
      if (!sent) { await supabaseAdmin.from("otp_challenges").delete().eq("id", challengeId);
        return { ok: false as const, message: "We could not email the code. Please try again shortly." }; }
      await supabaseAdmin.from("otp_challenges").update({ email_dispatched: true }).eq("id", challengeId);
    }
    return { ok: true as const, challengeId, emailHint: maskEmail(email), message: GENERIC };
  });

export const verifyCertificateDownload = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ certificateId: idSchema, challengeId: z.string().uuid(), code: z.string().regex(/^\d{4}$/) }).parse(input))
  .handler(async ({ data }): Promise<{ ok: true; certificate: IssuedCertificate; template: import("./certificate-template").CertificateTemplate | null } | { ok: false; message: string }> => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"]; const signingKey = process.env["CERGEMA_CERTIFICATE_SIGNING_KEY"];
    if (!pepper || !signingKey) return { ok: false, message: "Certificate downloads are temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ch = await supabaseAdmin.from("otp_challenges").select("*").eq("id", data.challengeId).eq("purpose", "certificate_download").maybeSingle();
    const c = ch.data;
    if (!c || c.consumed_at || new Date(c.expires_at).getTime() < Date.now()) return { ok: false, message: "This code has expired. Request a new one." };
    if (c.attempt_count >= 5) return { ok: false, message: "Too many wrong attempts. Request a new code." };
    const expected = Buffer.from(hmac(pepper, `${c.id}:${data.certificateId}:${data.code}`));
    const stored = Buffer.from(c.otp_digest);
    if (!c.email_dispatched || expected.length !== stored.length || !timingSafeEqual(expected, stored)) {
      await supabaseAdmin.from("otp_challenges").update({ attempt_count: c.attempt_count + 1 }).eq("id", c.id);
      return { ok: false, message: "That code is incorrect. Check the newest email and try again." };
    }
    await supabaseAdmin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", c.id);

    const p = await supabaseAdmin.from("participants")
      .select("id,certificate_id,name_english,name_devanagari,event_id,certificate_hash_sha256,certificate_issued_at,events!inner(title,organizations!inner(name))")
      .eq("certificate_id", data.certificateId).maybeSingle();
    if (!p.data) return { ok: false, message: "Certificate not found." };
    let hash = p.data.certificate_hash_sha256; let issuedAt = p.data.certificate_issued_at;
    if (!hash || !issuedAt) {
      issuedAt = new Date().toISOString();
      hash = hmac(signingKey, [p.data.certificate_id, p.data.name_english, p.data.name_devanagari ?? "", p.data.event_id, issuedAt].join("|"));
      const upd = await supabaseAdmin.from("participants").update({ certificate_hash_sha256: hash, certificate_issued_at: issuedAt })
        .eq("id", p.data.id).is("certificate_issued_at", null).select("certificate_hash_sha256,certificate_issued_at").maybeSingle();
      if (upd.data) { hash = upd.data.certificate_hash_sha256!; issuedAt = upd.data.certificate_issued_at!; }
      else {
        const again = await supabaseAdmin.from("participants").select("certificate_hash_sha256,certificate_issued_at").eq("id", p.data.id).single();
        hash = again.data?.certificate_hash_sha256 ?? hash; issuedAt = again.data?.certificate_issued_at ?? issuedAt;
      }
      await supabaseAdmin.from("audit_logs").insert({ action: "certificate_issued", event_id: p.data.event_id, metadata: { participantId: p.data.id, certificateId: p.data.certificate_id } });
    }
    const { parseLayout } = await import("./certificate-template");
    const tpl = await supabaseAdmin.from("certificate_templates").select("orientation,background_image_url,canvas_schema")
      .eq("event_id", p.data.event_id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const { resolveTemplate } = await import("./template-assets.server");
    const template = tpl.data ? await resolveTemplate(supabaseAdmin, {
      orientation: (tpl.data.orientation === "portrait" ? "portrait" : "landscape") as "landscape" | "portrait",
      backgroundUrl: tpl.data.background_image_url, layout: parseLayout(tpl.data.canvas_schema),
    }) : null;
    return { ok: true, certificate: {
      certificateId: p.data.certificate_id, nameEnglish: p.data.name_english, nameLocal: p.data.name_devanagari,
      eventTitle: p.data.events.title, organizationName: p.data.events.organizations.name, hash, issuedAt,
    }, template };
  });
