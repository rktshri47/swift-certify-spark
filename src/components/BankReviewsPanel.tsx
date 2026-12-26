import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Landmark, ShieldCheck, XCircle } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { listBankReviews, reviewBankAccount } from "@/lib/payout.functions";
import { BANK_STATUS_LABEL, type BankStatus } from "@/lib/payout-ledger";

/** SuperAdmin: check organizers' bank accounts before any money is sent. */
export function BankReviewsPanel() {
  const qc = useQueryClient();
  const fetchIt = useServerFn(listBankReviews), review = useServerFn(reviewBankAccount);
  const q = useQuery({ queryKey: ["bank-reviews"], queryFn: () => fetchIt() });
  const [showAll, setShowAll] = useState(false);
  const rows = (q.data ?? []).filter((r) => showAll || r.status === "pending");
  const act = async (id: string, status: "verified" | "rejected") => {
    const note = status === "rejected" ? prompt("Reason for not accepting (shown to organizer):") ?? "" : undefined;
    if (status === "rejected" && !note) return;
    try { await review({ data: { id, status, note } }); toast.success(status === "verified" ? "Account verified." : "Marked as not accepted."); qc.invalidateQueries({ queryKey: ["bank-reviews"] }); qc.invalidateQueries({ queryKey: ["payout"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not update."); }
  };
  return <section className="mt-8 rounded-2xl border bg-card p-4">
    <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto flex items-center gap-2 font-display text-xl font-semibold"><Landmark className="size-5 text-primary" />Bank account checks</h2>
      <Button size="sm" variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? "Show waiting only" : "Show all"}</Button></div>
    <p className="mt-1 text-xs text-muted-foreground">Match the holder name with the bank (cancelled cheque, passbook or a ₹1 test transfer) before verifying. Money can be sent only to verified accounts.</p>
    {rows.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{showAll ? "No bank accounts yet." : "No accounts waiting for checks."}</p> :
      <ul className="mt-3 divide-y">{rows.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
        <div className="mr-auto min-w-0"><p className="font-medium">{r.org}{r.label && <span className="text-muted-foreground"> · {r.label}</span>}</p>
          <p className="break-all text-xs text-muted-foreground">{r.holder} · A/c {r.account} · {r.ifsc}{r.bankName && ` · ${r.bankName}`}{r.branch && `, ${r.branch}`}</p></div>
        <span className="text-xs text-muted-foreground">{BANK_STATUS_LABEL[r.status as BankStatus]}</span>
        {r.status !== "verified" && <Button size="sm" onClick={() => act(r.id, "verified")}><ShieldCheck />Verify</Button>}
        {r.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => act(r.id, "rejected")}><XCircle />Reject</Button>}
      </li>)}</ul>}
  </section>;
}
