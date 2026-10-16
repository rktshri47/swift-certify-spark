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
