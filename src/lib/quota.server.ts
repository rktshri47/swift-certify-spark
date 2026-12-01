import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { countsPerEvent, istMonthStart } from "./quota";

/** Certificates counted against the plan allowance (mirrors issue_certificate_with_credit): the whole event for pay-per-event, this India-time month for other plans. Without an eventId, pay-per-event uses the organization's newest event. */
export async function certificatesUsed(db: SupabaseClient<Database>, orgId: string, tier: string, eventId?: string) {
  if (countsPerEvent(tier)) {
    let id = eventId;
    if (!id) {
      const { data } = await db.from("events").select("id").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(1).maybeSingle();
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
