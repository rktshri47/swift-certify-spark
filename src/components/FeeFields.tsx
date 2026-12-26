import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { getEventFeeOptions } from "@/lib/staff-data.functions";
import { feeFor, type FeeChoice } from "@/lib/event-fees";

export type FeeValue = { category: string; status: FeeChoice };

/** Organizer-only fee block: category plus Pending / Already paid / Complimentary. Hidden for free events. */
export function FeeFields({ eventId, value, onChange, idPrefix }: { eventId: string; value: FeeValue; onChange: (v: FeeValue) => void; idPrefix: string }) {
  const q = useQuery({ queryKey: ["event-fee-options", eventId], queryFn: () => getEventFeeOptions({ data: { eventId } }) });
  const fees = q.data;
  if (!fees?.isPaid) return null;
  const amount = feeFor({ ...fees, category: value.category || null }).amount;
  const options: { id: FeeChoice; label: string }[] = [
    { id: "pending", label: "Pay at the counter" },
    { id: "paid", label: "Already paid" },
    { id: "exempt", label: "Complimentary (no fee)" },
  ];
  return <div className="grid gap-3 rounded-2xl border p-3">
    {fees.tiers.length > 0 && <div className="grid gap-1">
      <Label htmlFor={`${idPrefix}-cat`}>Fee category</Label>
      <select id={`${idPrefix}-cat`} className="h-9 rounded-md border bg-background px-2 text-sm" value={value.category} onChange={(e) => onChange({ ...value, category: e.target.value })}>
        <option value="">Choose…</option>
        {fees.tiers.map((t) => <option key={t.name} value={t.name}>{t.name} — ₹{t.fee}</option>)}
      </select>
    </div>}
    <div className="grid gap-1">
      <span className="text-sm font-medium">Fee</span>
      <div className="flex flex-wrap gap-3">
        {options.map((o) => <label key={o.id} className="flex items-center gap-1.5 text-sm"><input type="radio" name={`${idPrefix}-fee`} checked={value.status === o.id} onChange={() => onChange({ ...value, status: o.id })} />{o.label}</label>)}
      </div>
      <p className="text-xs text-muted-foreground">{value.status === "exempt" ? "No fee will be asked at the gate." : value.status === "paid" ? `₹${amount} recorded as received.` : `₹${amount} will be collected at the counter.`}</p>
    </div>
  </div>;
}
