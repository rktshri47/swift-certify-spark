// Server-only: reads the charges that apply to an event's online payments.
import { ratesFor, splitFee, type OnlineRates } from "./convenience-fee";

export type FeeEvent = { online_fee_on_top: boolean; event_payout_settings: { gateway_fee_percent: number | null; platform_fee_percent: number | null } | null };

/** Returns a function giving any event's rates, so several events need one settings read. Throws rather than guess a charge. */
export async function rateReader(db: any): Promise<(e: FeeEvent) => OnlineRates> {
  const { data, error } = await db.from("platform_settings").select("default_gateway_fee_percent,default_platform_fee_percent").eq("id", "global_config").maybeSingle();
  if (error) throw new Error("Payment charges could not be read. Please try again.");
  return (e) => ratesFor(e.event_payout_settings, data);
}

/** What the participant pays online for this fee. */
export async function splitForEvent(db: any, e: FeeEvent, fee: number) {
  return splitFee(fee, e.online_fee_on_top ? (await rateReader(db))(e) : { gateway: 0, platform: 0 }, e.online_fee_on_top);
}
