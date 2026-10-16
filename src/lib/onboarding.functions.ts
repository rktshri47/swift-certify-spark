import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_OWNED_WORKSPACES = 3;

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "org";

/** Lets any signed-in user start their own free organizer workspace and become its admin. */
export const createMyWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    name: z.string().trim().min(2).max(120),
    mobile: z.string().trim().regex(/^[6-9]\d{9}$/),
  }))
  .handler(async ({ data, context }) => {
    const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    if (!email) return { ok: false as const, message: "Your account needs an email address first." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { count } = await supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true })
      .eq("user_id", context.userId).eq("role", "org_admin");
    if ((count ?? 0) >= MAX_OWNED_WORKSPACES) {
      return { ok: false as const, message: "You already manage the maximum number of free workspaces." };
    }

    const slug = `${slugify(data.name)}-${crypto.randomUUID().slice(0, 6)}`;
    const { data: org, error } = await supabaseAdmin.from("organizations")
      .insert({ name: data.name, slug, primary_email: email, primary_mobile: data.mobile, tier: "free_community" })
      .select("id").single();
    if (error || !org) return { ok: false as const, message: "Your workspace could not be created. Please try again." };

    const { error: roleErr } = await supabaseAdmin.from("user_roles")
      .insert({ user_id: context.userId, organization_id: org.id, role: "org_admin" });
    if (roleErr) return { ok: false as const, message: "Your workspace could not be created. Please try again." };

    const { data: contact } = await supabaseAdmin.from("staff_contacts").select("user_id").eq("user_id", context.userId).maybeSingle();
    if (!contact) {
      await supabaseAdmin.from("staff_contacts").insert({ user_id: context.userId, mobile_number: data.mobile, is_active: true });
    }

    await supabaseAdmin.from("audit_logs").insert({
      organization_id: org.id, action: "workspace_self_created", performed_by: context.userId, metadata: { name: data.name },
    });

    // Welcome AI credits: only on the user's first workspace, ever.
    let welcomeCredits = 0;
    const { count: prior } = await supabaseAdmin.from("audit_logs").select("id", { count: "exact", head: true })
      .eq("performed_by", context.userId).eq("action", "welcome_credits_granted");
    if ((count ?? 0) === 0 && (prior ?? 0) === 0) {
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
    const [{ data: orgs }, { data: events }] = await Promise.all([
      supabaseAdmin.from("organizations").select("id,name,tier").in("id", orgIds),
      supabaseAdmin.from("events").select("id,organization_id,title,slug,start_date,is_published,is_completed")
        .in("organization_id", orgIds).order("start_date", { ascending: false }).limit(100),
    ]);
    const evIds = (events ?? []).map((e) => e.id);
    const counts = new Map<string, number>();
    if (evIds.length) {
      const { data: parts } = await supabaseAdmin.from("participants").select("event_id").in("event_id", evIds);
      for (const p of parts ?? []) counts.set(p.event_id, (counts.get(p.event_id) ?? 0) + 1);
    }
    return (orgs ?? []).map((o) => ({
      id: o.id, name: o.name, tier: o.tier,
      events: (events ?? []).filter((e) => e.organization_id === o.id).map((e) => ({
        id: e.id, title: e.title, slug: e.slug, startDate: e.start_date,
        isPublished: e.is_published, isCompleted: e.is_completed, registrations: counts.get(e.id) ?? 0,
      })),
    }));
  });
