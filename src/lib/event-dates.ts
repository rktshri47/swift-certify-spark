/** One readable "start – end" date line for an event, in Indian time, so every screen shows the full span. */
export function eventDateRange(start: string | null | undefined, end?: string | null, style: "short" | "long" = "short"): string {
  if (!start) return "";
  const opt: Intl.DateTimeFormatOptions = { day: "numeric", month: style === "long" ? "long" : "short", year: "numeric", timeZone: "Asia/Kolkata" };
  const f = (d: string) => new Date(d).toLocaleDateString("en-IN", opt);
  const a = f(start), b = end ? f(end) : a;
  return a === b ? a : `${a} – ${b}`;
}
