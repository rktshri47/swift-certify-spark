export type AttendanceStatus = { verified: true; checkedInAt: string; checkedOutAt: string | null; minutes: number | null } | { verified: false };

/** A certificate counts as attendance-backed only when a check-in was recorded with a timestamp. */
export function attendanceStatus(checkinStatus: boolean, checkinTimestamp: string | null, checkoutTimestamp: string | null = null): AttendanceStatus {
  if (!checkinStatus || !checkinTimestamp) return { verified: false };
  const minutes = attendedMinutes(checkinTimestamp, checkoutTimestamp);
  return { verified: true, checkedInAt: checkinTimestamp, checkedOutAt: minutes === null ? null : checkoutTimestamp, minutes };
}

/** Whole minutes between entry and exit scans; null when there is no usable exit scan. */
export function attendedMinutes(checkinTimestamp: string | null, checkoutTimestamp: string | null): number | null {
  if (!checkinTimestamp || !checkoutTimestamp) return null;
  const ms = new Date(checkoutTimestamp).getTime() - new Date(checkinTimestamp).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60000) : null;
}

/** "3 h 20 min", "45 min", "2 h". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}

/** Decimal hours for registers and spreadsheets, e.g. 200 min → 3.33. */
export const decimalHours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;
