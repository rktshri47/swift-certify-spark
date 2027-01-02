import { rupees } from "@/lib/convenience-fee";

/** Event fee, online convenience fee and total, shown before an online payment. */
export function FeeBreakup({ fee, convenienceFee, total }: { fee: number; convenienceFee: number; total: number }) {
  return <dl className="space-y-1.5 rounded-2xl border bg-background p-3 text-sm">
    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Registration fee</dt><dd className="tabular-nums">{rupees(fee)}</dd></div>
    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Online convenience fee</dt><dd className="tabular-nums">{rupees(convenienceFee)}</dd></div>
    <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold"><dt>Total to pay</dt><dd className="tabular-nums">{rupees(total)}</dd></div>
  </dl>;
}
