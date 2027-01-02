/** One readable "start – end" date line for an event, in Indian time, so every screen shows the full span. */
export function eventDateRange(start: string | null | undefined, end?: string | null, style: "short" | "long" = "short"): string {
  if (!start) return "";
  const opt: Intl.DateTimeFormatOptions = { day: "numeric", month: style === "long" ? "long" : "short", year: "numeric", timeZone: "Asia/Kolkata" };
  const f = (d: string) => new Date(d).toLocaleDateString("en-IN", opt);
  const a = f(start), b = end ? f(end) : a;
  return a === b ? a : `${a} – ${b}`;
}

/** Every event time is typed, saved and shown in Indian time, whatever the computer's own time zone is. */
const IST = "Asia/Kolkata";
const IST_AHEAD_MS = 330 * 60_000;

/** "2027-01-10T16:00" typed in the editor (Indian time) as the exact moment to save. */
export const istToIso = (typed: string): string => new Date(`${typed.slice(0, 16)}:00+05:30`).toISOString();

/** A saved moment as the editor's "YYYY-MM-DDTHH:mm", in Indian time. */
export const isoToIst = (iso: string): string => new Date(new Date(iso).getTime() + IST_AHEAD_MS).toISOString().slice(0, 16);

const clock = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST }).replace(/\s/g, " ").toLowerCase();

/** Date and time of an event in one line: one day shows its hours, several days show both dates with their times. */
export function eventWhen(start: string | null | undefined, end?: string | null): string {
  if (!start) return "";
  const a = new Date(start), b = new Date(end ?? start);
  const from = eventDateRange(start), to = eventDateRange(end ?? start);
  if (Number.isNaN(b.getTime()) || b <= a) return `${from} · ${clock(a)} IST`;
  if (from !== to) return `${from}, ${clock(a)} – ${to}, ${clock(b)} IST`;
  return clock(a) === clock(b) ? `${from} · ${clock(a)} IST` : `${from} · ${clock(a)} – ${clock(b)} IST`;
}

/** True when a typed day (YYYY-MM-DD) is before today in India. */
export const isPastDay = (day: string, now = Date.now()): boolean => day !== "" && day < new Date(now + IST_AHEAD_MS).toISOString().slice(0, 10);

export const EVENT_OVER = "This event is over. Registration is closed.";

/**
 * True once an event has ended. When the saved end is not after the start (older events saved with one time),
 * the event runs until midnight of its first day in Indian time.
 */
export function isEventOver(start: string, end: string | null | undefined, now = Date.now()): boolean {
  const from = Date.parse(start), to = Date.parse(end ?? start);
  if (Number.isNaN(from)) return false;
  return now >= (to > from ? to : Date.parse(`${isoToIst(new Date(from).toISOString()).slice(0, 10)}T00:00:00+05:30`) + 86_400_000);
}

const minutes = (local: string) => Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));

/**
 * True when a schedule row's time cannot belong to the event. Times are free text ("10:30", "Day 2, 4 pm"), so anything unclear is left alone.
 * `start` and `end` are the editor's Indian-time values.
 */
export function outsideEvent(time: string, start: string, end: string): boolean {
  if (!start || !end || end <= start) return false;
  const days = Math.round((Date.parse(end.slice(0, 10)) - Date.parse(start.slice(0, 10))) / 86_400_000) + 1;
  const named = time.match(/\bday\s*[-:]?\s*(\d{1,2})\b/i);
  const day = named ? Number(named[1]) : days === 1 ? 1 : null;
  if (day === null) return false;
  if (day < 1 || day > days) return true;
  const rest = named ? time.replace(named[0], " ") : time;
  const t = rest.match(/\b(\d{1,2})[:.](\d{2})\s*([ap])?\.?m?\b/i) ?? rest.match(/\b(\d{1,2})()\s*([ap])\.?m\b/i);
  if (!t) return false;
  const h = Number(t[1]), m = Number(t[2] || 0), half = t[3]?.toLowerCase();
  if (h > 23 || m > 59) return false;
  // "4:00" without am or pm may mean either, so it is wrong only when both readings are. From 9 on, no one leaves out "pm".
  const hours = half ? [(h % 12) + (half === "p" ? 12 : 0)] : h >= 1 && h <= 8 ? [h, h + 12] : [h];
  return hours.every((x) => { const at = x * 60 + m; return (day === 1 && at < minutes(start)) || (day === days && at > minutes(end)); });
}
