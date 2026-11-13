import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Enquiry = z.object({
  institutionName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  mobile: z.string().trim().regex(/^\+?[0-9]{10,15}$/),
  city: z.string().trim().max(100).optional(),
  branches: z.number().int().min(1).max(100000).optional(),
  yearlyCertificates: z.number().int().min(1).max(100000000).optional(),
  message: z.string().trim().max(1000).optional(),
});

type EnquiryData = z.infer<typeof Enquiry>;

async function saveEnquiry(data: EnquiryData, userId: string | null) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  let q = supabaseAdmin.from("enterprise_enquiries").select("id", { count: "exact", head: true }).gte("created_at", since);
  q = userId ? q.eq("user_id", userId) : q.ilike("email", data.email);
  const { count } = await q;
  if ((count ?? 0) >= 5) throw new Error("Too many enquiries today. We will contact you soon.");
  const { error } = await supabaseAdmin.from("enterprise_enquiries").insert({
    user_id: userId, institution_name: data.institutionName, contact_name: data.contactName, email: data.email, mobile: data.mobile,
    city: data.city || null, branches: data.branches ?? null, yearly_certificates: data.yearlyCertificates ?? null, message: data.message || null,
  });
  if (error) throw new Error("Enquiry could not be saved.");
  try {
    const { sendEmail, escapeHtml: h } = await import("./mail.server");
    const { data: admins } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "platform_admin");
    const ids = [...new Set((admins ?? []).map((a) => a.user_id))];
    const rows = [["Institution", data.institutionName], ["City", data.city], ["Contact", data.contactName], ["Email", data.email], ["Mobile", data.mobile],
      ["Branches", data.branches?.toString()], ["Certificates / year", data.yearlyCertificates?.toLocaleString("en-IN")], ["Message", data.message], ["Signed in", userId ? "Yes" : "No (guest)"]]
      .filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555">${k}</td><td style="padding:4px 0"><b>${h(String(v))}</b></td></tr>`).join("");
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px"><h1 style="font-size:20px">New Enterprise enquiry</h1><table>${rows}</table><p style="color:#555;font-size:13px;margin-top:16px">You can also see all enquiries on the Orgs page in CerGeMA.</p></div>`;
    for (const id of ids) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
      if (u.user?.email) await sendEmail(u.user.email, `New Enterprise enquiry: ${data.institutionName}`, html);
    }
  } catch (e) { console.error("Enterprise enquiry email failed", e); }
  return { ok: true };
}

/** Signed-in enquiry: linked to the user's account. */
export const submitEnterpriseEnquiry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => Enquiry.parse(i))
  .handler(async ({ data, context }) => saveEnquiry(data, context.userId));

/** Guest enquiry: anyone can send one; limited per email per day. */
export const submitGuestEnterpriseEnquiry = createServerFn({ method: "POST" })
  .inputValidator((i) => Enquiry.parse(i))
  .handler(async ({ data }) => saveEnquiry(data, null));

/** Details we already know about the signed-in user, to pre-fill the form. */
export const getEnterprisePrefill = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const { data: { user } } = await sb.auth.getUser();
    const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
    const { data: contact } = await sb.from("staff_contacts").select("mobile_number").eq("user_id", context.userId).maybeSingle();
    const { data: roles } = await sb.from("user_roles").select("organization_id, role").eq("user_id", context.userId).not("organization_id", "is", null);
    const orgId = (roles ?? []).find((r: any) => r.role === "org_admin")?.organization_id ?? roles?.[0]?.organization_id;
    let org: { name: string; primary_mobile: string } | null = null;
    if (orgId) { const { data } = await sb.from("organizations").select("name, primary_mobile").eq("id", orgId).maybeSingle(); org = data; }
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    return {
      name: str(meta["full_name"]) || str(meta["name"]),
      email: user?.email ?? "",
      mobile: contact?.mobile_number || user?.phone || str(meta["mobile"]) || org?.primary_mobile || "",
      institution: org?.name ?? "",
      city: str(meta["city"]),
    };
  });

export const listEnterpriseEnquiries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (!(roles ?? []).some((r: any) => r.role === "platform_admin")) throw new Error("Not allowed.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("enterprise_enquiries").select("*").order("created_at", { ascending: false }).limit(100);
    return data ?? [];
  });
