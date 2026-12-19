import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { batchOnFreeAllowance, countsPerEvent, istMonthStart } from "./quota";

/** Certificates counted against the allowance (mirrors issue_certificate_with_credit): the whole event for a pay-per-event full event, this India-time month for other plans, and this month's batch certificates for a pay-per-event batch. Without an eventId, pay-per-event uses the organization's newest full event. */
export async function certificatesUsed(db: SupabaseClient<Database>, orgId: string, tier: string, eventId?: string, certificateOnly = false) {
  if (batchOnFreeAllowance(tier, certificateOnly)) {
    const { count } = await db.from("participants").select("id,events!inner(organization_id,certificate_only)", { count: "exact", head: true })
      .eq("events.organization_id", orgId).eq("events.certificate_only", true).gte("certificate_issued_at", istMonthStart().toISOString());
    return count ?? 0;
  }
  if (countsPerEvent(tier)) {
    let id = eventId;
    if (!id) {
      const { data } = await db.from("events").select("id").eq("organization_id", orgId).eq("certificate_only", false).order("created_at", { ascending: false }).limit(1).maybeSingle();
      id = data?.id;
    }
    if (!id) return 0;
    const { count } = await db.from("participants").select("id", { count: "exact", head: true }).eq("event_id", id).not("certificate_issued_at", "is", null);
    return count ?? 0;
  }
  const { count } = await db.from("participants").select("id,events!inner(organization_id)", { count: "exact", head: true })
    .eq("events.organization_id", orgId).gte("certificate_issued_at", istMonthStart().toISOString());
  return count ?? 0;
}

/** Preserve the organization screens' newest-full-event scope, with its level and title explicit. */
export async function allowanceEvent(db: SupabaseClient<Database>, orgId: string, tier: string, eventId?: string, certificateOnly = false) {
  if (!countsPerEvent(tier, certificateOnly)) return null;
  let q = db.from("events").select("id,title,event_level").eq("organization_id", orgId).eq("certificate_only", false);
  if (eventId) q = q.eq("id", eventId);
  const { data, error } = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Event allowance could not be loaded.");
  return data;
}
