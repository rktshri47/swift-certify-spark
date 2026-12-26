/** Everything about joining an online or hybrid event: which events have it, what a usable link is and when the button works. */

/** The Join button opens this many minutes before the event starts. */
export const JOIN_OPENS_MINUTES = 30;

export const isOnlineEvent = (eventType: string | null | undefined) => eventType === "virtual" || eventType === "hybrid";

/** A clean https link, or null when the text is not one. "meet.google.com/abc" is accepted and completed. */
export function meetingLink(raw: string | null | undefined): string | null {
  const text = raw?.trim() ?? "";
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username ? url.href : null;
  } catch { return null; }
}

export type JoinFacts = {
  eventType: string; published: boolean; completed: boolean; startDate: string; endDate: string;
  paymentStatus: string | null; hasLink: boolean;
};
/** none = not an online event · waiting = no link yet · fee = fee unpaid · early = not open yet · open = can join · ended = over */
export type JoinState = "none" | "waiting" | "fee" | "early" | "open" | "ended";

export const joinOpensAt = (startDate: string) => new Date(startDate).getTime() - JOIN_OPENS_MINUTES * 60_000;

/** The one rule for joining; the account page shows it and the server applies it again before giving the link. */
export function joinState(f: JoinFacts, now: number = Date.now()): JoinState {
  if (!isOnlineEvent(f.eventType) || !f.published) return "none";
  if (f.completed || now > new Date(f.endDate).getTime()) return "ended";
  if (f.paymentStatus === "pending") return "fee";
  if (!f.hasLink) return "waiting";
  return now < joinOpensAt(f.startDate) ? "early" : "open";
}

/** Recording access is independent of live attendance and meeting-link availability. */
export type RecordingState = "none" | "early" | "fee" | "waiting" | "open";
export function recordingState(f: JoinFacts, now: number = Date.now()): RecordingState {
  if (!isOnlineEvent(f.eventType) || !f.published) return "none";
  if (!f.completed && !(now >= new Date(f.endDate).getTime())) return "early";
  if (f.paymentStatus === "pending") return "fee";
  if (!f.hasLink) return "waiting";
  return "open";
}
