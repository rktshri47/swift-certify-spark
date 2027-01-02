import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rupees, splitFee, totalPercent, type OnlineRates } from "@/lib/convenience-fee";

/** Organizer's choice of who pays the online charge, with the result for every fee of the event. */
export function OnlineChargeChoice({ value, onChange, fees, rates }: { value: "participant" | "organizer"; onChange: (v: "participant" | "organizer") => void; fees: { name: string; fee: number }[]; rates: OnlineRates }) {
  const onTop = value === "participant";
  const rows = fees.filter((f) => f.fee > 0).map((f) => ({ name: f.name, ...splitFee(f.fee, rates, onTop) }));
  return <div className="space-y-3 rounded-2xl bg-muted/50 p-3">
    <label className="block space-y-1.5 text-sm font-medium"><span>Who pays the online payment charge?</span>
      <Select value={value} onValueChange={(v) => onChange(v === "participant" ? "participant" : "organizer")}><SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="organizer">We pay it from the fee</SelectItem><SelectItem value="participant">Participant pays it on top</SelectItem></SelectContent></Select></label>
    {rows.length > 0 && <div className="rounded-xl border bg-background px-3 text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 border-b py-2 text-xs text-muted-foreground"><span>Fee</span><span className="w-20 text-right">They pay</span><span className="w-20 text-right">You receive</span></div>
      {rows.map((r, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 border-b py-2 last:border-0"><span className="min-w-0 break-words">{r.name}<span className="block text-xs text-muted-foreground tabular-nums">{rupees(r.fee)}{r.convenienceFee > 0 ? ` + ${rupees(r.convenienceFee)}` : ""}</span></span><span className="w-20 text-right tabular-nums">{rupees(r.total)}</span><span className="w-20 text-right font-semibold tabular-nums">{rupees(r.organizerGets)}</span></div>)}
    </div>}
    <p className="text-xs text-muted-foreground">{onTop ? "Participants see this as “Online convenience fee” before they pay." : "The charge is taken from the fee before it is sent to you."} The charge is {Number(totalPercent(rates).toFixed(2))}% of each online payment. Payments at the venue desk have no charge, and people who already paid are not affected.</p>
    {onTop && <p className="text-xs text-muted-foreground"><b className="font-semibold text-foreground">Refunds:</b> If a participant cancels, the convenience fee is not refunded. If the event is cancelled, you refund the full amount they paid, including the convenience fee.</p>}
  </div>;
}
