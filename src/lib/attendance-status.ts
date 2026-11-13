export type AttendanceStatus = { verified: true; checkedInAt: string } | { verified: false };

/** A certificate counts as attendance-backed only when a check-in was recorded with a timestamp. */
export function attendanceStatus(checkinStatus: boolean, checkinTimestamp: string | null): AttendanceStatus {
  return checkinStatus && checkinTimestamp ? { verified: true, checkedInAt: checkinTimestamp } : { verified: false };
}
