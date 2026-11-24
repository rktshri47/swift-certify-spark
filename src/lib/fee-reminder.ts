/** Only unpaid attendees with a real amount due and a real email get a fee reminder. */
export type ReminderCandidate = { payment_status: string | null; fee_due_inr: number | null; email: string | null };
export function needsFeeReminder(p: ReminderCandidate): boolean {
  return p.payment_status === "pending" && Number(p.fee_due_inr ?? 0) > 0 && !!p.email && !p.email.endsWith("@spot.cergema.local");
}
