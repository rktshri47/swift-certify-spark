import { createHmac, timingSafeEqual } from "crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { CertificateTemplate } from "./certificate-template";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasIssuedCertificate, holderCanSeeCertificate } from "./certificate-access";
import { feeOrderNotes, onlinePaidFields, splitFee } from "./convenience-fee";
import { isOnlineEvent, joinState, meetingLink, recordingState } from "./online-join";
import { readCertificateBatch, type CertificateBatch } from "./certificate-batch";
import { groupsLocked, groupStep, type GroupStep } from "./groups";

const CODE_TTL_MS = 10 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const SESSION_MS = 15 * 60 * 1000;
const MAX_CODES_PER_WINDOW = 3;
const GENERIC = "If these details match a registration, a 4-digit code has been emailed.";

export type IssuedCertificate = {
  certificateId: string; nameEnglish: string; nameLocal: string | null;
  eventTitle: string; organizationName: string; hash: string; issuedAt: string;
  role?: string; roleDetail?: string | null; roleWith?: string[]; poweredBy?: boolean;
  certificateBatch?: CertificateBatch | null;
  guardianName?: string | null; recipientOrganization?: string | null; designation?: string | null;
  groupName?: string | null; groupRole?: string | null;
};
export type CertificateListItem = {
  participantId: string; registrationId: string; name: string; eventTitle: string; organizationName: string;
  eventDate: string; eventEndDate: string | null; status: "ready" | "event_not_completed" | "not_checked_in" | "fee_pending"; feeDue?: number;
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

const lookupSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("email"), value: z.string().trim().toLowerCase().email().max(200) }),
  z.object({ mode: z.literal("id"), value: z.string().trim().min(8).max(24).transform((s) => s.toUpperCase()) }),
]);
type Lookup = z.infer<typeof lookupSchema>;

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
const P_SELECT = "id,certificate_id,email,name_english,checkin_status,payment_status,fee_due_inr,certificate_issued_at,certificate_hash_sha256,event_id,events!inner(title,start_date,end_date,is_completed,is_published,online_fee_on_top,organizations!inner(name))";

/** Resolve the email a lookup is tied to (for ID lookups, the email on file). */
async function resolveEmail(admin: Admin, lookup: Lookup) {
  if (lookup.mode === "email") return lookup.value;
  const p = await admin.from("participants").select("email,certificate_issued_at,certificate_hash_sha256,events!inner(is_published)").eq("certificate_id", lookup.value).maybeSingle();
  if (!p.data || !holderCanSeeCertificate(p.data.events.is_published, p.data.certificate_issued_at, p.data.certificate_hash_sha256)) return null;
  return p.data?.email?.toLowerCase() ?? null;
}

async function listFor(admin: Admin, lookup: Lookup, email: string): Promise<CertificateListItem[]> {
  let q = admin.from("participants").select(P_SELECT);
  q = lookup.mode === "id" ? q.eq("certificate_id", lookup.value) : q.ilike("email", email.replace(/[%_\\]/g, "\\$&"));
  const { data } = await q.order("created_at", { ascending: false }).limit(100);
  return (data ?? []).filter((p) => (p.email ?? "").toLowerCase() === email && holderCanSeeCertificate(p.events.is_published, p.certificate_issued_at, p.certificate_hash_sha256)).map((p) => ({
    participantId: p.id, registrationId: p.certificate_id, name: p.name_english,
    eventTitle: p.events.title, organizationName: p.events.organizations.name, eventDate: p.events.start_date, eventEndDate: (p.events as any).end_date ?? null,
    status: hasIssuedCertificate(p.certificate_issued_at, p.certificate_hash_sha256)
      ? p.payment_status === "pending" ? "fee_pending" : "ready"
      : !p.events.is_completed ? "event_not_completed" : !p.checkin_status ? "not_checked_in" : p.payment_status === "pending" ? "fee_pending" : "ready",
    // With a convenience fee on top the pay page shows the full amount, so the button does not name a smaller one.
    ...(p.events.online_fee_on_top ? {} : { feeDue: Number(p.fee_due_inr ?? 0) }),
  }));
}

export const startCertificateDownload = createServerFn({ method: "POST" })
  .inputValidator((input) => lookupSchema.parse(input))
  .handler(async ({ data }) => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false as const, message: "Certificate downloads are temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const lookupDigest = hmac(pepper, `certlookup:${data.mode}:${data.value}`);
    const recent = await supabaseAdmin.from("otp_challenges").select("id", { count: "exact", head: true })
      .eq("contact_digest", lookupDigest).eq("purpose", "certificate_download")
      .gte("created_at", new Date(Date.now() - WINDOW_MS).toISOString());
    if ((recent.count ?? 0) >= MAX_CODES_PER_WINDOW)
      return { ok: false as const, message: "Too many codes requested. Please wait 15 minutes and try again." };

    const email = await resolveEmail(supabaseAdmin, data);
    const items = email ? await listFor(supabaseAdmin, data, email) : [];
    const known = !!email && items.length > 0;

    const challengeId = crypto.randomUUID();
    const code = createCode();
    await supabaseAdmin.from("otp_challenges").insert({
      id: challengeId, contact_digest: lookupDigest, purpose: "certificate_download",
      otp_digest: known ? hmac(pepper, `${challengeId}:${email}:${code}`) : hmac(pepper, crypto.randomUUID()),
      expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    });
    if (known && email) {
      const { sendEmail } = await import("./mail.server");
      const sent = await sendEmail(email, "Your Utsara certificate code",
        `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:24px">Open your certificates</h1><p>Use this code on the Utsara Certificates page:</p><p style="font-size:36px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. Do not share it.</p></div>`);
      if (!sent) { await supabaseAdmin.from("otp_challenges").delete().eq("id", challengeId);
        return { ok: false as const, message: "We could not email the code. Please try again shortly." }; }
      await supabaseAdmin.from("otp_challenges").update({ email_dispatched: true }).eq("id", challengeId);
      // Also send the same code by SMS to the registered mobile (best effort).
      try {
        let mq = supabaseAdmin.from("participants").select("mobile_number").not("mobile_number", "is", null);
        mq = data.mode === "id" ? mq.eq("certificate_id", data.value) : mq.ilike("email", email.replace(/[%_\\]/g, "\\$&"));
        const m = await mq.limit(1).maybeSingle();
        if (m.data?.mobile_number) await (await import("./sms.server")).sendOtpSms(m.data.mobile_number, code);
      } catch (e) { console.warn("Certificate code SMS skipped", e); }
    }
    const hint = data.mode === "email" ? maskEmail(data.value) : known && email ? maskEmail(email) : "the email on file";
    return { ok: true as const, challengeId, emailHint: hint, message: GENERIC };
  });

async function loadSession(admin: Admin, pepper: string, lookup: Lookup, challengeId: string) {
  const ch = await admin.from("otp_challenges").select("*").eq("id", challengeId).eq("purpose", "certificate_download").maybeSingle();
  const c = ch.data;
  if (!c || c.contact_digest !== hmac(pepper, `certlookup:${lookup.mode}:${lookup.value}`)) return null;
  return c;
}

export const verifyCertificateDownload = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ lookup: lookupSchema, challengeId: z.string().uuid(), code: z.string().regex(/^\d{4}$/) }).parse(input))
  .handler(async ({ data }): Promise<{ ok: true; items: CertificateListItem[] } | { ok: false; message: string }> => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"];
    if (!pepper) return { ok: false, message: "Certificate downloads are temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const c = await loadSession(supabaseAdmin, pepper, data.lookup, data.challengeId);
    if (!c || c.consumed_at || new Date(c.expires_at).getTime() < Date.now()) return { ok: false, message: "This code has expired. Request a new one." };
    if (c.attempt_count >= 5) return { ok: false, message: "Too many wrong attempts. Request a new code." };
    const email = await resolveEmail(supabaseAdmin, data.lookup);
    const expected = Buffer.from(hmac(pepper, `${c.id}:${email ?? ""}:${data.code}`));
    const stored = Buffer.from(c.otp_digest);
    if (!email || !c.email_dispatched || expected.length !== stored.length || !timingSafeEqual(expected, stored)) {
      await supabaseAdmin.from("otp_challenges").update({ attempt_count: c.attempt_count + 1 }).eq("id", c.id);
      return { ok: false, message: "That code is incorrect. Check the newest email and try again." };
    }
    await supabaseAdmin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", c.id);
    return { ok: true, items: await listFor(supabaseAdmin, data.lookup, email) };
  });

export const issueCertificate = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ lookup: lookupSchema, challengeId: z.string().uuid(), participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<{ ok: true; certificate: IssuedCertificate; template: CertificateTemplate | null } | { ok: false; message: string }> => {
    const pepper = process.env["CERGEMA_OTP_PEPPER"]; const signingKey = process.env["CERGEMA_CERTIFICATE_SIGNING_KEY"];
    if (!pepper || !signingKey) return { ok: false, message: "Certificate downloads are temporarily unavailable." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const c = await loadSession(supabaseAdmin, pepper, data.lookup, data.challengeId);
    if (!c?.consumed_at || Date.now() - new Date(c.consumed_at).getTime() > SESSION_MS)
      return { ok: false, message: "Your session has expired. Request a new code." };
    const email = await resolveEmail(supabaseAdmin, data.lookup);
    if (!email) return { ok: false, message: "Certificate not found." };
    const item = (await listFor(supabaseAdmin, data.lookup, email)).find((i) => i.participantId === data.participantId);
    if (!item) return { ok: false, message: "Certificate not found." };
    if (item.status === "event_not_completed") return { ok: false, message: "Your certificate will be available after the event ends." };
    if (item.status === "not_checked_in") return { ok: false, message: "Certificates are issued only to attendees who checked in." };
    if (item.status === "fee_pending") return { ok: false, message: FEE_MSG };
    return issueForParticipant(supabaseAdmin, data.participantId, signingKey);
  });

const FEE_MSG = "Your registration fee is pending. Please pay the organizer to unlock your certificate.";

const NO_CREDIT_MSG = "Certificate temporarily unavailable. The organizer has been notified.";

async function issueForParticipant(supabaseAdmin: Admin, participantId: string, signingKey: string): Promise<{ ok: true; certificate: IssuedCertificate; template: CertificateTemplate | null } | { ok: false; message: string }> {
    const p = await supabaseAdmin.from("participants")
      .select("id,certificate_id,name_english,name_devanagari,guardian_name,organization_or_school,designation_or_grade,email,event_id,certificate_hash_sha256,certificate_issued_at,issued_org_name,participant_role,role_detail,certificate_enabled,payment_status,events!inner(title,event_page_content,organizations!inner(name,tier))")
      .eq("id", participantId).single();
    if (!p.data) return { ok: false, message: "Certificate not found." };
    if (p.data.payment_status === "pending") return { ok: false, message: FEE_MSG };
    if (!p.data.certificate_enabled) return { ok: false, message: "The organizer has not set a certificate for this registration." };
    let hash = p.data.certificate_hash_sha256; let issuedAt = p.data.certificate_issued_at;
    if (!hash || !issuedAt) {
      issuedAt = new Date().toISOString();
      hash = hmac(signingKey, [p.data.certificate_id, p.data.name_english, p.data.name_devanagari ?? "", p.data.event_id, issuedAt].join("|"));
      const rpc = await supabaseAdmin.rpc("issue_certificate_with_credit", { _participant: p.data.id, _hash: hash, _issued_at: issuedAt });
      const r = (rpc.data ?? {}) as { status?: string; hash?: string; issued_at?: string; charged?: boolean; organization_id?: string };
      if (rpc.error || !r.status || r.status === "not_found") return { ok: false, message: "Certificate could not be issued. Please try again." };
      if (r.status === "insufficient") {
        const orgId = r.organization_id!;
        const org = await supabaseAdmin.from("organizations").select("name,primary_email,low_balance_notified_at").eq("id", orgId).single();
        const last = org.data?.low_balance_notified_at ? new Date(org.data.low_balance_notified_at).getTime() : 0;
        if (org.data?.primary_email && Date.now() - last > 6 * 3600 * 1000) {
          const { sendEmail, escapeHtml } = await import("./mail.server");
          await sendEmail(org.data.primary_email, "Utsara: please recharge your wallet",
            `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px"><h1 style="font-size:22px">Wallet empty</h1><p>${escapeHtml(org.data.name)} has used all its included certificates and has no credits left. Attendees cannot open new certificates until you recharge in the Utsara Wallet.</p></div>`);
          await supabaseAdmin.from("organizations").update({ low_balance_notified_at: new Date().toISOString() }).eq("id", orgId);
        }
        return { ok: false, message: NO_CREDIT_MSG };
      }
      hash = r.hash ?? hash; issuedAt = r.issued_at ?? issuedAt;
      if (r.status === "issued") await supabaseAdmin.from("audit_logs").insert({ action: "certificate_issued", event_id: p.data.event_id, metadata: { participantId: p.data.id, certificateId: p.data.certificate_id, charged: !!r.charged } });
    }
    // Written by the database at the moment of issue, so a later group change never alters this certificate.
    const { data: issuedGroup } = await supabaseAdmin.from("participants").select("issued_group_name,issued_group_role").eq("id", p.data.id).maybeSingle();
    const { parseLayout } = await import("./certificate-template");
    const tpl = await supabaseAdmin.from("certificate_templates").select("orientation,background_image_url,canvas_schema")
      .eq("event_id", p.data.event_id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const { resolveTemplate } = await import("./template-assets.server");
    const template = tpl.data ? await resolveTemplate(supabaseAdmin, {
      orientation: (tpl.data.orientation === "portrait" ? "portrait" : "landscape") as "landscape" | "portrait",
      backgroundUrl: tpl.data.background_image_url, layout: parseLayout(tpl.data.canvas_schema),
    }) : null;
    // A joint paper names its other authors on the certificate.
    const roleWith = await (await import("./paper-link.server")).certificatePartners(supabaseAdmin, p.data);
    return { ok: true, certificate: {
      certificateId: p.data.certificate_id, nameEnglish: p.data.name_english, nameLocal: p.data.name_devanagari,
      eventTitle: p.data.events.title, organizationName: p.data.issued_org_name ?? p.data.events.organizations.name, hash, issuedAt,
      guardianName: p.data.guardian_name, recipientOrganization: p.data.organization_or_school, designation: p.data.designation_or_grade,
      groupName: issuedGroup?.issued_group_name ?? null, groupRole: issuedGroup?.issued_group_role ?? null,
      role: p.data.participant_role, roleDetail: p.data.role_detail, roleWith, poweredBy: p.data.events.organizations.tier === "free_community",
      certificateBatch: readCertificateBatch(p.data.events.event_page_content),
    }, template };
}

export type MyRegistration = {
  participantId: string; registrationId: string; name: string; nameLocal: string | null; eventTitle: string; eventSlug: string;
  organizationName: string; startDate: string; endDate: string; venue: string | null;
  checkedIn: boolean; isCompleted: boolean; isPublished: boolean; issued: boolean; correctionUntil: string | null;
  allowPapers: boolean; paper: { no: string; status: string } | null; role: string; roleDetail: string | null; feePending: number | null;
  isPaid: boolean; paymentStatus: string; feeCategory: string | null; amountPaid: number;
  /** Added to the fee when paying online; 0 when the organizer pays the charge. */
  convenienceFee: number;
  /** Convenience fee already paid online, included in amountPaid; 0 when none was charged. */
  convenienceFeePaid: number;
  feeTiers: { name: string; fee: number; earlyFee: number | null }[]; flatFee: number; earlyBirdUntil: string | null; flatEarlyFee: number | null;
  /** The link itself is never listed; joinMyOnlineEvent gives it only while joining is allowed. */
  eventType: string; hasMeetingLink: boolean; hasRecordingLink: boolean; joinNote: string | null;
  group: MyGroup;
};
/** Groups of one registration; `waiting` is a group joined through an invite but not entered yet (fee unpaid, or full by then). */
export type MyGroup = {
  step: GroupStep; locked: boolean; maxSize: number; canSwitch: boolean; waiting: string | null;
  mine: { name: string; code: string; token: string; lead: boolean; members: { id: string; name: string; lead: boolean }[] } | null;
};

function claimEmail(claims: Record<string, unknown>) {
  return typeof claims["email"] === "string" ? claims["email"].toLowerCase() : "";
}

/** Signed-in user's own registrations, matched by their verified account email. */
export const getMyAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = claimEmail(context.claims);
    const rolesQuery = context.supabase.from("user_roles").select("role,organization_id,organizations(name)").eq("user_id", context.userId);
    const toRoles = (rows: Awaited<typeof rolesQuery>["data"]) => (rows ?? []).map((r) => ({ role: r.role, organization: (r.organizations as { name: string } | null)?.name ?? null }));
    if (!email) return { email, roles: toRoles((await rolesQuery).data), registrations: [] as MyRegistration[] };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { typoWindowUntil } = await import("./typo-window");
    // Roles and registrations do not depend on each other, so they are fetched together.
    const [{ data: roleRows }, { data }] = await Promise.all([rolesQuery, supabaseAdmin.from("participants")
      .select("id,event_id,certificate_id,email,name_english,name_devanagari,is_locked,checkin_status,certificate_issued_at,certificate_hash_sha256,participant_role,role_detail,payment_status,fee_due_inr,fee_category,amount_paid_inr,convenience_fee_inr,group_id,wanted_group_id,events!inner(groups_enabled,group_max_size,group_switch_allowed,group_lock_at,title,slug,event_type,start_date,end_date,venue_name,is_completed,is_published,event_page_content,is_paid,registration_fee_inr,fee_tiers,early_bird_until,online_fee_on_top,event_payout_settings(gateway_fee_percent,platform_fee_percent),organizations!inner(name),event_online_settings(meeting_url,join_note,recording_url))")
      .ilike("email", email.replace(/[%_\\]/g, "\\$&"))
      .order("created_at", { ascending: false }).limit(200)]);
    const roles = toRoles(roleRows);
    const visible = (data ?? []).filter((p) => (p.email ?? "").toLowerCase() === email && holderCanSeeCertificate(p.events.is_published, p.certificate_issued_at, p.certificate_hash_sha256));
    const eventIds = [...new Set(visible.filter((p) => p.events.is_published).map((p) => p.event_id))];
    const [{ data: paperRows }, { data: absRows }] = eventIds.length ? await Promise.all([
      supabaseAdmin.from("event_paper_settings").select("event_id,enabled,deadline").in("event_id", eventIds),
      supabaseAdmin.from("event_abstracts").select("event_id,submission_no,status").in("event_id", eventIds).eq("author_email", email),
    ]) : [{ data: [] }, { data: [] }];
    const inGroups = visible.filter((p) => p.events.is_published && p.events.groups_enabled);
    const groups = new Map((await (await import("./groups.server")).groupsWithMembers(supabaseAdmin, { ids: [...new Set(inGroups.flatMap((p) => [p.group_id, p.wanted_group_id]).filter((x): x is string => !!x))] })).map((g) => [g.id, g]));
    const papersOpen = new Set((paperRows ?? []).filter((s) => s.enabled && (!s.deadline || new Date(s.deadline) > new Date())).map((s) => s.event_id));
    const paperBy = new Map((absRows ?? []).map((a) => [a.event_id, { no: a.submission_no as string, status: a.status as string }]));
    const groupOf = (p: (typeof visible)[number]): MyGroup => {
      const g = p.group_id ? groups.get(p.group_id) : undefined;
      const facts = { enabled: p.events.is_published && p.events.groups_enabled, inGroup: !!g, paymentStatus: p.payment_status, lockAt: p.events.group_lock_at, completed: p.events.is_completed, issued: !!p.certificate_issued_at };
      return { step: groupStep(facts), locked: groupsLocked(facts), maxSize: p.events.group_max_size, canSwitch: p.events.group_switch_allowed,
        waiting: !g && p.wanted_group_id ? groups.get(p.wanted_group_id)?.name ?? null : null,
        mine: g ? { name: g.name, code: g.code, token: g.token, lead: g.leadId === p.id, members: g.members } : null };
    };
    const rates = visible.some((p) => p.payment_status === "pending" && p.events.online_fee_on_top) ? await (await import("./online-fee.server")).rateReader(supabaseAdmin) : null;
    const registrations: MyRegistration[] = visible.map((p) => ({
      convenienceFee: rates && p.payment_status === "pending" && p.events.online_fee_on_top ? splitFee(Number(p.fee_due_inr ?? 0), rates(p.events), true).convenienceFee : 0,
      group: groupOf(p),
      participantId: p.id, registrationId: p.certificate_id, name: p.name_english, nameLocal: p.name_devanagari,
      eventTitle: p.events.title, eventSlug: p.events.slug, organizationName: p.events.organizations.name,
      startDate: p.events.start_date, endDate: p.events.end_date, venue: p.events.venue_name,
      checkedIn: p.checkin_status, isCompleted: p.events.is_completed, isPublished: p.events.is_published, issued: hasIssuedCertificate(p.certificate_issued_at, p.certificate_hash_sha256),
      correctionUntil: p.events.is_completed && p.checkin_status
        ? typoWindowUntil(p.events.end_date, { issued: Boolean(p.certificate_issued_at), locked: p.is_locked }) : null,
      allowPapers: papersOpen.has(p.event_id), paper: paperBy.get(p.event_id) ?? null,
      role: p.participant_role, roleDetail: p.role_detail,
      feePending: p.payment_status === "pending" ? Number(p.fee_due_inr ?? 0) : null,
      isPaid: Boolean(p.events.is_paid), paymentStatus: p.payment_status ?? "not_required", feeCategory: p.fee_category, amountPaid: Number(p.amount_paid_inr ?? 0) + Number(p.convenience_fee_inr ?? 0),
      convenienceFeePaid: p.payment_status === "paid" ? Number(p.convenience_fee_inr ?? 0) : 0,
      feeTiers: (Array.isArray(p.events.fee_tiers) ? p.events.fee_tiers : []) as MyRegistration["feeTiers"], flatFee: Number(p.events.registration_fee_inr ?? 0), earlyBirdUntil: p.events.early_bird_until, flatEarlyFee: ((p.events.event_page_content ?? {}) as { early_fee_inr?: number | null }).early_fee_inr ?? null,
      eventType: p.events.event_type, hasMeetingLink: Boolean(p.events.event_online_settings?.meeting_url), hasRecordingLink: Boolean(p.events.event_online_settings?.recording_url),
      // The note may hold a passcode, so it waits for the fee like the link does.
      joinNote: isOnlineEvent(p.events.event_type) && p.events.is_published && p.payment_status !== "pending" ? p.events.event_online_settings?.join_note ?? null : null,
    }));
    return { email, roles, registrations };
  });

/** Attendee joins an online or hybrid event: gives the meeting link and records the attendance the first time. */
export const joinMyOnlineEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("participants")
      .select("id,email,event_id,checkin_status,payment_status,events!inner(organization_id,event_type,start_date,end_date,is_completed,is_published,event_online_settings(meeting_url))")
      .eq("id", data.participantId).maybeSingle();
    if (!p || !email || (p.email ?? "").toLowerCase() !== email || !p.events.is_published) return { ok: false as const, message: "Registration not found." };
    const url = meetingLink(p.events.event_online_settings?.meeting_url);
    const state = joinState({ eventType: p.events.event_type, published: p.events.is_published, completed: p.events.is_completed, startDate: p.events.start_date, endDate: p.events.end_date, paymentStatus: p.payment_status, hasLink: !!url });
    if (state !== "open" || !url) return { ok: false as const, message: {
      none: "This event has no online session.", waiting: "The organizer has not added the joining link yet.", fee: "Please pay the fee first. Then you can join.",
      early: "Joining has not opened yet. Please come back closer to the start time.", ended: "The online session has ended.", open: "The organizer has not added the joining link yet." }[state] };
    let attended = p.checkin_status;
    if (!attended) {
      // Someone already marked at the gate keeps that record; only a first attendance is written here.
      const marked = await supabaseAdmin.from("participants").update({ checkin_status: true, checkin_timestamp: new Date().toISOString(), attendance_mode: "online" }).eq("id", p.id).eq("checkin_status", false).select("id");
      attended = !marked.error;
      if (marked.error) console.error("online attendance failed", marked.error);
      else if (marked.data.length) await supabaseAdmin.from("audit_logs").insert({ action: "online_join", event_id: p.event_id, organization_id: p.events.organization_id, performed_by: context.userId, metadata: { participantId: p.id } });
    }
    return { ok: true as const, url, attended };
  });

/** Release a recording to its verified registered holder; never writes attendance. */
export const watchMyEventRecording = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("participants")
      .select("email,payment_status,events!inner(event_type,start_date,end_date,is_completed,is_published,event_online_settings(recording_url))")
      .eq("id", data.participantId).maybeSingle();
    if (!p || !email || (p.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    const url = meetingLink(p.events.event_online_settings?.recording_url);
    const state = recordingState({ eventType: p.events.event_type, published: p.events.is_published, completed: p.events.is_completed, startDate: p.events.start_date, endDate: p.events.end_date, paymentStatus: p.payment_status, hasLink: !!url });
    if (state !== "open" || !url) return { ok: false as const, message: {
      none: "This event has no available recording.", early: "The recording opens after the event ends.", fee: "Please clear the fee before watching.", waiting: "The organizer has not added a recording yet.", open: "The recording is not available." }[state] };
    return { ok: true as const, url };
  });

/** Attendee self-correction of their name during the 24-hour window, before issuance. */
export const correctMyName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    participantId: z.string().uuid(),
    nameEnglish: z.string().trim().min(2).max(120),
    nameLocal: z.string().trim().max(120).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { typoWindowUntil } = await import("./typo-window");
    const p = await supabaseAdmin.from("participants")
      .select("email,name_english,name_devanagari,is_locked,checkin_status,certificate_issued_at,event_id,events!inner(end_date,is_completed,is_published,organization_id)")
      .eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email || !p.data.events.is_published)
      return { ok: false as const, message: "Registration not found." };
    const until = p.data.events.is_completed && p.data.checkin_status
      ? typoWindowUntil(p.data.events.end_date, { issued: Boolean(p.data.certificate_issued_at), locked: p.data.is_locked }) : null;
    if (!until) return { ok: false as const, message: "The name correction window has closed for this certificate." };
    const upd = await supabaseAdmin.from("participants")
      .update({ name_english: data.nameEnglish, name_devanagari: data.nameLocal || null })
      .eq("id", data.participantId).is("certificate_issued_at", null);
    if (upd.error) return { ok: false as const, message: "Could not save the correction. Please try again." };
    await supabaseAdmin.from("audit_logs").insert({
      action: "participant_typo_corrected", event_id: p.data.event_id, organization_id: p.data.events.organization_id, performed_by: context.userId,
      metadata: { participantId: data.participantId, from: { en: p.data.name_english, local: p.data.name_devanagari }, to: { en: data.nameEnglish, local: data.nameLocal || null } },
    });
    return { ok: true as const };
  });

export const openMyCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const signingKey = process.env["CERGEMA_CERTIFICATE_SIGNING_KEY"];
    if (!signingKey) return { ok: false as const, message: "Certificate downloads are temporarily unavailable." };
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const p = await supabaseAdmin.from("participants").select("email,checkin_status,certificate_issued_at,certificate_hash_sha256,events!inner(is_completed,is_published)").eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email || !holderCanSeeCertificate(p.data.events.is_published, p.data.certificate_issued_at, p.data.certificate_hash_sha256)) return { ok: false as const, message: "Certificate not found." };
    // Retrieving an already-issued copy does not issue again or require attendance/completion retroactively.
    if (!hasIssuedCertificate(p.data.certificate_issued_at, p.data.certificate_hash_sha256)) {
      if (!p.data.events.is_completed) return { ok: false as const, message: "Your certificate will be available after the event ends." };
      if (!p.data.checkin_status) return { ok: false as const, message: "Certificates are issued only to attendees who checked in." };
    }
    return issueForParticipant(supabaseAdmin, data.participantId, signingKey);
  });

/** Participant adds or clears their own paper / poster title, before their certificate is issued. */
export const setMyPaperTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid(), title: z.string().trim().max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const p = await supabaseAdmin.from("participants")
      .select("email,participant_role,certificate_issued_at,event_id,events!inner(event_page_content,organization_id)")
      .eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    if (!(p.data.events.event_page_content as { allow_papers?: boolean } | null)?.allow_papers) return { ok: false as const, message: "This event does not take paper titles." };
    if (p.data.certificate_issued_at) return { ok: false as const, message: "Your certificate is already issued. Please contact the organizer." };
    if (p.data.participant_role !== "participant" && p.data.participant_role !== "presenter") return { ok: false as const, message: "Your role was set by the organizer. Please contact them to change it." };
    const title = data.title.trim();
    const upd = await supabaseAdmin.from("participants").update({ participant_role: title ? "presenter" : "participant", role_detail: title || null }).eq("id", data.participantId);
    if (upd.error) return { ok: false as const, message: "Could not save. Please try again." };
    return { ok: true as const };
  });

/** Staff: issue (if needed) and return certificates for selected people, for printing on the spot. */
export const issueCertificatesForPrint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ eventId: z.string().uuid(), participantIds: z.array(z.string().uuid()).min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ev = await supabaseAdmin.from("events").select("organization_id").eq("id", data.eventId).maybeSingle();
    if (!ev.data) return { ok: false as const, message: "Event not found." };
    const { data: roles } = await context.supabase.from("user_roles").select("role,organization_id").eq("user_id", context.userId);
    const allowed = (roles ?? []).some((r) => r.role === "platform_admin" || (r.organization_id === ev.data!.organization_id && (r.role === "org_admin" || r.role === "event_manager")));
    if (!allowed) return { ok: false as const, message: "Only organizers can print certificates." };
    const signingKey = process.env["CERGEMA_CERTIFICATE_SIGNING_KEY"];
    if (!signingKey) return { ok: false as const, message: "Certificate signing is not set up yet." };
    const { data: rows } = await supabaseAdmin.from("participants").select("id,certificate_id,name_english").eq("event_id", data.eventId).in("id", data.participantIds);
    const certificates: IssuedCertificate[] = []; const skipped: { name: string; certificateId: string; reason: string }[] = []; let template: CertificateTemplate | null = null;
    for (const row of rows ?? []) {
      const r = await issueForParticipant(supabaseAdmin, row.id, signingKey);
      if (r.ok) { certificates.push(r.certificate); template = template ?? r.template; } else skipped.push({ name: row.name_english, certificateId: row.certificate_id, reason: r.message === NO_CREDIT_MSG ? "No included certificates or credits left" : r.message });
    }
    if (certificates.length) await supabaseAdmin.from("audit_logs").insert({ action: "certificates_printed", event_id: data.eventId, organization_id: ev.data.organization_id, performed_by: context.userId, metadata: { count: certificates.length } });
    return { ok: true as const, certificates, template, skipped: skipped.length, skippedPeople: skipped };
  });

/** Attendee picks their fee slab on My account; allowed only while the fee is still unpaid. */
export const setMyFeeCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid(), category: z.string().trim().min(1).max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { feeFor } = await import("./event-fees");
    const p = await supabaseAdmin.from("participants").select("email,payment_status,events!inner(is_paid,registration_fee_inr,fee_tiers,early_bird_until)").eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    if (p.data.payment_status !== "pending") return { ok: false as const, message: "Your fee is already settled. Contact the organizer to change your category." };
    const tiers = (Array.isArray(p.data.events.fee_tiers) ? p.data.events.fee_tiers : []) as { name: string; fee: number; earlyFee: number | null }[];
    if (!p.data.events.is_paid || !tiers.some((t) => t.name === data.category)) return { ok: false as const, message: "Please choose a valid category." };
    const amount = feeFor({ flatFee: p.data.events.registration_fee_inr ?? 0, tiers, earlyBirdUntil: p.data.events.early_bird_until, category: data.category }).amount;
    const upd = await supabaseAdmin.from("participants").update({ fee_category: data.category, fee_due_inr: amount, payment_status: amount > 0 ? "pending" : "not_required" }).eq("id", data.participantId).eq("payment_status", "pending");
    if (upd.error) return { ok: false as const, message: "Could not save. Please try again." };
    return { ok: true as const, amount };
  });

/** Starts a real online fee payment; returns { live:false } when online payment is not set up (dashboard then shows demo). */
export const startMyFeePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { razorpayKeys, createRazorpayOrder } = await import("./razorpay.server");
    if (!razorpayKeys()) return { ok: true as const, live: false as const };
    const p = await supabaseAdmin.from("participants").select("email,name_english,mobile_number,payment_status,fee_due_inr,fee_category,events!inner(title,fee_tiers,online_fee_on_top,event_payout_settings(gateway_fee_percent,platform_fee_percent))").eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    if (p.data.payment_status !== "pending") return { ok: false as const, message: "Your fee is already settled." };
    const tiers = Array.isArray(p.data.events.fee_tiers) ? p.data.events.fee_tiers : [];
    if (tiers.length && !p.data.fee_category) return { ok: false as const, message: "Please choose your category first." };
    const amount = Number(p.data.fee_due_inr ?? 0);
    if (amount <= 0) return { ok: false as const, message: "No fee is due." };
    try {
      const { splitForEvent } = await import("./online-fee.server");
      const split = await splitForEvent(supabaseAdmin, p.data.events, amount);
      const o = await createRazorpayOrder(split.total, `fee_${data.participantId.slice(0, 8)}_${Date.now()}`, feeOrderNotes(data.participantId, split, p.data.events.online_fee_on_top));
      return { ok: true as const, live: true as const, ...o, description: `Registration fee — ${p.data.events.title}`.slice(0, 250), prefill: { name: p.data.name_english ?? "", email: p.data.email ?? "", contact: p.data.mobile_number ?? "" } };
    } catch (e) { return { ok: false as const, message: e instanceof Error ? e.message : "Could not start payment." }; }
  });

export const confirmMyFeePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ orderId: z.string().min(5).max(60), paymentId: z.string().min(5).max(60), signature: z.string().min(10).max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { verifyRazorpayPayment } = await import("./razorpay.server");
    let v; try { v = await verifyRazorpayPayment(data); } catch (e) { return { ok: false as const, message: e instanceof Error ? e.message : "Payment could not be verified." }; }
    const pid = v.notes["participantId"];
    if (v.notes["kind"] !== "fee" || !pid) return { ok: false as const, message: "Payment could not be verified." };
    const p = await supabaseAdmin.from("participants").select("email,payment_status,payment_reference,event_id,events!inner(organization_id)").eq("id", pid).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    if (p.data.payment_status === "paid") return { ok: true as const, amount: v.amountInr, reference: p.data.payment_reference ?? data.paymentId };
    const upd = await supabaseAdmin.from("participants").update(onlinePaidFields(v, data.paymentId)).eq("id", pid).eq("payment_status", "pending");
    if (upd.error) return { ok: false as const, message: "Payment received but could not be recorded. Please show this payment id at the desk: " + data.paymentId };
    await supabaseAdmin.from("audit_logs").insert({ action: "fee_paid_online", event_id: p.data.event_id, organization_id: p.data.events.organization_id, performed_by: context.userId, metadata: { participantId: pid, amount: v.amountInr, orderId: data.orderId, paymentId: data.paymentId } });
    return { ok: true as const, amount: v.amountInr, reference: data.paymentId };
  });

/** Demo payment: marks the attendee's pending fee as paid without real money, until a real gateway is connected. */
export const payMyFeeDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const p = await supabaseAdmin.from("participants").select("email,payment_status,fee_due_inr,fee_category,event_id,events!inner(fee_tiers,organization_id)").eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    if (p.data.payment_status !== "pending") return { ok: false as const, message: "Your fee is already settled." };
    const tiers = Array.isArray(p.data.events.fee_tiers) ? p.data.events.fee_tiers : [];
    if (tiers.length && !p.data.fee_category) return { ok: false as const, message: "Please choose your category first." };
    const amount = Number(p.data.fee_due_inr ?? 0);
    const b = new Uint8Array(4); crypto.getRandomValues(b);
    const reference = `DEMO-${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    const upd = await supabaseAdmin.from("participants").update({ payment_status: "paid", amount_paid_inr: amount, payment_reference: reference }).eq("id", data.participantId).eq("payment_status", "pending");
    if (upd.error) return { ok: false as const, message: "Payment could not be recorded. Please try again." };
    await supabaseAdmin.from("audit_logs").insert({ action: "fee_paid_demo", event_id: p.data.event_id, organization_id: p.data.events.organization_id, performed_by: context.userId, metadata: { participantId: data.participantId, amount, reference } });
    return { ok: true as const, amount, reference };
  });

/** Attendee cancels their own registration — only before check-in and before any certificate is issued. */
export const cancelMyRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ participantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const email = claimEmail(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const p = await supabaseAdmin.from("participants").select("email,checkin_status,certificate_issued_at,payment_status,certificate_id,event_id,events!inner(organization_id)").eq("id", data.participantId).maybeSingle();
    if (!p.data || !email || (p.data.email ?? "").toLowerCase() !== email) return { ok: false as const, message: "Registration not found." };
    if (p.data.checkin_status || p.data.certificate_issued_at) return { ok: false as const, message: "You have already attended this event, so the registration cannot be cancelled." };
    // The database archives paid details in the same transaction before deletion.
    const del = await supabaseAdmin.from("participants").delete().eq("id", data.participantId)
      .eq("email", p.data.email).eq("checkin_status", false).is("certificate_issued_at", null).select("id,payment_status");
    if (del.error || !del.data?.length) return { ok: false as const, message: "Could not cancel right now. Please contact the organizer." };
    await supabaseAdmin.from("audit_logs").insert({ action: "registration_cancelled_by_attendee", event_id: p.data.event_id, organization_id: p.data.events.organization_id, performed_by: context.userId, metadata: { participantId: data.participantId, registrationId: p.data.certificate_id, paymentStatus: del.data[0]?.payment_status } });
    return { ok: true as const, wasPaid: del.data[0]?.payment_status === "paid" };
  });

/** Records the first time the holder downloads their certificate; the stored hash proves they hold it. */
export const markCertificateDownloaded = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ certificateId: z.string().min(3).max(64), hash: z.string().min(16).max(128) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("participants").update({ certificate_downloaded_at: new Date().toISOString() })
      .eq("certificate_id", data.certificateId.toUpperCase()).eq("certificate_hash_sha256", data.hash).is("certificate_downloaded_at", null);
    return { ok: true as const };
  });
