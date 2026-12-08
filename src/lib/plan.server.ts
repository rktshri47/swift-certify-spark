import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Ends yearly/custom plans whose date has passed (the database moves them to Free or Pay per event). Call before any plan is read for a decision. */
export async function settleExpiredPlans(db: SupabaseClient<Database>, orgId?: string | null) {
  const { error } = await db.rpc("settle_expired_plans", orgId ? { _org: orgId } : {});
  if (error) console.error("settle_expired_plans failed", error.message);
}
