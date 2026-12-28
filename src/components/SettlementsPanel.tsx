import { RowsSkeleton } from "@/components/PageEnter";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Banknote } from "@/components/icons";
import { listSettlements } from "@/lib/payout.functions";
import { PAYOUT_STATUS_LABEL, type PayoutStatus } from "@/lib/payout-ledger";

const inr = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function SettlementsPanel() {
  const fetchIt = useServerFn(listSettlements);
  const q = useQuery({ queryKey: ["settlements"], queryFn: () => fetchIt() });
  const rows = q.data ?? [];
  const due = rows.reduce((s, r) => s + r.balance, 0), paid = rows.reduce((s, r) => s + r.disbursed, 0);
  return <section className="mt-8 rounded-2xl border bg-card p-4">
    <div className="flex flex-wrap items-end gap-3"><h2 className="mr-auto flex items-center gap-2 font-display text-xl font-semibold"><Banknote className="size-5 text-primary" />Settlements & payouts</h2>
      <span className="text-sm">Paid out <b>{inr(paid)}</b> · Still due <b>{inr(due)}</b></span></div>
    {q.isLoading ? <RowsSkeleton rows={3} className="mt-3"/> : rows.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No online fee collections yet.</p> :
      <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="py-2">Event</th><th>Status</th><th className="text-right">For organizer</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th /></tr></thead>
        <tbody className="divide-y">{rows.map((r) => <tr key={r.eventId}><td className="py-2"><p className="font-medium">{r.title}</p><p className="text-xs text-muted-foreground">{r.org}{r.requestedAt && r.balance > 0 ? " · payout requested" : ""}</p></td>
          <td>{PAYOUT_STATUS_LABEL[r.status as PayoutStatus]}{r.installments > 0 && <span className="text-xs text-muted-foreground"> · {r.installments} part(s)</span>}</td>
          <td className="text-right">{inr(r.netPayable)}</td><td className="text-right">{inr(r.disbursed)}</td><td className="text-right font-semibold">{inr(r.balance)}</td>
          <td className="text-right"><Link to="/admin/hub/$eventId" params={{ eventId: r.eventId }} search={{ tab: "accounts" } as any} className="text-primary underline">Open</Link></td></tr>)}</tbody></table></div>}
  </section>;
}
