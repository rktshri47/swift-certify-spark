// What a full event unlocks. Standard: public page, registration, fees, attendance, certificates.
// Conference Pro: all of that plus papers, review and the souvenir book.
// The level is fixed when the event is made (from the pass or plan used) and is raised only by a paid upgrade.
import { needsEventPass, type FullEventCost } from "./event-limits";

export const EVENT_LEVELS = ["standard", "conference_pro"] as const;
export type EventLevel = (typeof EVENT_LEVELS)[number];

export const LEVEL_LABEL: Record<EventLevel, string> = { standard: "Standard", conference_pro: "Conference Pro" };
export const PASS_LABEL: Record<EventLevel, string> = { standard: "Standard Event Pass", conference_pro: "Conference Pro Pass" };

/** What the one free pilot event unlocks. */
export const PILOT_LEVEL: EventLevel = "standard";

const YEARLY = new Set(["institutional_pro", "enterprise"]);
/** Yearly and custom plans include Conference Pro for every event made while they run. */
export function planIncludesConferencePro(tier: string | null | undefined) { return YEARLY.has(String(tier ?? "")); }

export function readLevel(v: unknown): EventLevel { return v === "conference_pro" ? "conference_pro" : "standard"; }

/** Papers, review and the souvenir book belong to Conference Pro only. */
export function levelHasPapers(level: unknown) { return readLevel(level) === "conference_pro"; }

export const PAPERS_LOCKED_MESSAGE = "Papers and the souvenir book are part of Conference Pro. Upgrade this event to use them.";

export type Passes = { standard: number; conference: number };

/** What one more full event uses up and which level it gets. One pass is used by one event; `wanted` is the organizer's choice when a pass is needed. */
export function planFullEvent(tier: string | null | undefined, fullEvents: number, passes: Passes, wanted?: EventLevel | null): { cost: FullEventCost; level: EventLevel } {
  const has: Record<EventLevel, boolean> = { standard: passes.standard >= 1, conference_pro: passes.conference >= 1 };
  if (!needsEventPass(tier, fullEvents)) {
    if (planIncludesConferencePro(tier)) return { cost: "included", level: "conference_pro" };
    // The pilot is kept for later when the organizer chooses a pass they hold for the other level.
    return wanted && wanted !== PILOT_LEVEL && has[wanted] ? { cost: "pass", level: wanted } : { cost: "pilot", level: PILOT_LEVEL };
  }
  if (wanted) return { cost: has[wanted] ? "pass" : "blocked", level: wanted };
  if (has.standard) return { cost: "pass", level: "standard" };
  if (has.conference_pro) return { cost: "pass", level: "conference_pro" };
  return { cost: "blocked", level: "standard" };
}

/** Raising a Standard event to Conference Pro costs only the difference between the two pass prices. */
export function upgradePriceInr(standardPrice: number | null | undefined, conferencePrice: number | null | undefined): number | null {
  if (standardPrice == null || conferencePrice == null) return null;
  return Math.max(0, conferencePrice - standardPrice);
}
