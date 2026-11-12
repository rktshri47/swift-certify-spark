import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireVerifiedStaff } from "./staff-data.functions";

// Name/contact edits keep the organization id and web address (slug) unchanged, so events, certificates and links never break.
async function allowed(context: any, orgId: string) {
  const a = await requireVerifiedStaff(context);
  const ok = a.roles.some((r: any) => r.role === "platform_admin" || (r.role === "org_admin" && r.organization_id === orgId));
  if (!ok) throw new Error("Only the organization admin can change these details.");
  return a;
}

export const getOrgProfile = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const a = await allowed(context, data.organizationId);
    const { data: o } = await a.supabaseAdmin.from("organizations").select("id,name,primary_email,primary_mobile").eq("id", data.organizationId).maybeSingle();
    if (!o) throw new Error("Organization not found.");
    return { id: o.id, name: o.name, email: o.primary_email, mobile: o.primary_mobile };
  });

export const updateOrgProfile = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ organizationId: z.string().uuid(), name: z.string().trim().min(2, "Enter the organization name.").max(160),
    email: z.string().trim().toLowerCase().email("Enter a valid email."), mobile: z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "Enter mobile with country code, e.g. +919876543210") }).parse(i))
  .handler(async ({ data, context }) => {
    const a = await allowed(context, data.organizationId);
    const db = a.supabaseAdmin;
    const { data: before } = await db.from("organizations").select("name,primary_email,primary_mobile").eq("id", data.organizationId).maybeSingle();
    if (!before) throw new Error("Organization not found.");
    const { error } = await db.from("organizations").update({ name: data.name, primary_email: data.email, primary_mobile: data.mobile, updated_at: new Date().toISOString() }).eq("id", data.organizationId);
    if (error) throw new Error("Details could not be saved.");
    await db.from("audit_logs").insert({ organization_id: data.organizationId, action: before.name !== data.name ? "organization_renamed" : "organization_profile_updated", performed_by: context.userId,
      metadata: { before: { name: before.name, email: before.primary_email, mobile: before.primary_mobile }, after: { name: data.name, email: data.email, mobile: data.mobile } } } as any);
    return { ok: true };
  });
