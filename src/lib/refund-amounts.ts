/** Cancellation by a participant: the organizer's policy applies to the fee only. */
export function refundAmounts(fee: number, convenienceFee: number | null) {
  const eligibleFee = Math.max(0, fee);
  const nonRefundable = Math.max(0, convenienceFee ?? 0);
  return { eligibleFee, nonRefundable, totalPaid: Math.round((eligibleFee + nonRefundable) * 100) / 100 };
}