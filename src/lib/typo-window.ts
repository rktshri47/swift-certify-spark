/** Attendees may fix their own name for 24 hours after the event ends, until the certificate is issued. */
export const TYPO_WINDOW_MS = 24 * 60 * 60 * 1000;

export function typoWindowUntil(endDate: string, opts: { issued: boolean; locked: boolean }, now = Date.now()): string | null {
  if (opts.issued || opts.locked) return null;
  const end = new Date(endDate).getTime();
  if (!Number.isFinite(end)) return null;
  const until = end + TYPO_WINDOW_MS;
  return now < until ? new Date(until).toISOString() : null;
}
