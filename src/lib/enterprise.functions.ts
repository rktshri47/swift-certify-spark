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

export const submitEnterpriseEnquiry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => Enquiry.parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await supabaseAdmin.from("enterprise_enquiries").select("id", { count: "exact", head: true }).eq("user_id", context.userId).gte("created_at", since);
    if ((count ?? 0) >= 5) throw new Error("Too many enquiries today. We will contact you soon.");
    const { error } = await supabaseAdmin.from("enterprise_enquiries").insert({
      user_id: context.userId, institution_name: data.institutionName, contact_name: data.contactName, email: data.email, mobile: data.mobile,
      city: data.city || null, branches: data.branches ?? null, yearly_certificates: data.yearlyCertificates ?? null, message: data.message || null,
    });
    if (error) throw new Error("Enquiry could not be saved.");
    try {
      const { sendEmail, escapeHtml: h } = await import("./mail.server");
      const { data: admins } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "platform_admin");
      const ids = [...new Set((admins ?? []).map((a) => a.user_id))];
      const rows = [["Institution", data.institutionName], ["City", data.city], ["Contact", data.contactName], ["Email", data.email], ["Mobile", data.mobile],
        ["Branches", data.branches?.toString()], ["Certificates / year", data.yearlyCertificates?.toLocaleString("en-IN")], ["Message", data.message]]
        .filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555">${k}</td><td style="padding:4px 0"><b>${h(String(v))}</b></td></tr>`).join("");
      const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px"><h1 style="font-size:20px">New Enterprise enquiry</h1><table>${rows}</table><p style="color:#555;font-size:13px;margin-top:16px">You can also see all enquiries on the Orgs page in CerGeMA.</p></div>`;
      for (const id of ids) {
        const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
        if (u.user?.email) await sendEmail(u.user.email, `New Enterprise enquiry: ${data.institutionName}`, html);
      }
    } catch (e) { console.error("Enterprise enquiry email failed", e); }
    return { ok: true };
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
