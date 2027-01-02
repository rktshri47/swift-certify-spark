import { useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Banknote, Clock, Download, Pencil, Plus, Send, ShieldCheck, Star, Trash2, XCircle } from "@/components/icons";
import { RowsSkeleton } from "@/components/PageEnter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chooseEventBank, getEventPayout, getEventRefunds, manageBankAccount, recordPayout, requestPayout, reviewBankAccount, saveBankAccount, setPayoutFees } from "@/lib/payout.functions";
import { refundAmounts } from "@/lib/refund-amounts";
import { BANK_STATUS_LABEL, PAYOUT_STATUS_LABEL, type BankStatus } from "@/lib/payout-ledger";

const inr = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const STATUS_CLS: Record<string, string> = { settled: "bg-success/15 text-success", partial: "bg-chart-4/20 text-foreground", pending: "bg-destructive/10 text-destructive", nothing_due: "bg-muted text-muted-foreground" };
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

export function PayoutPanel({ eventId }: { eventId: string }) {
  const qc = useQueryClient();
  const fetchIt = useServerFn(getEventPayout);
  const q = useQuery({ queryKey: ["payout", eventId], queryFn: () => fetchIt({ data: { eventId } }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["payout", eventId] }); qc.invalidateQueries({ queryKey: ["settlements"] }); };
  const reqFn = useServerFn(requestPayout);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <RowsSkeleton rows={2} className=""/>;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">Payout details could not be loaded.</p>;
  const d = q.data, s = d.summary;
  function csv() {
    const lines = [["#", "Date", "Amount (INR)", "Method", "UTR / Ref", "Note"].join(","), ...d.entries.map((e, i) => [i + 1, e.paidOn, e.amount, e.method.toUpperCase(), e.utr, `"${e.note.replace(/"/g, '""')}"`].join(",")),
      "", `Online fees collected,${s.gross}`, ...(d.coveredCount ? [`Convenience fee paid by participants,${d.convenienceCollected}`] : []), `Gateway fee (${d.gatewayFeePercent}%),${s.gatewayFee}`, `Platform fee (${d.platformFeePercent}%),${s.platformFee}`, `Net payable,${s.netPayable}`, `Paid so far,${s.disbursed}`, `Balance due,${s.balance}`];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv" })); a.download = "payout-ledger.csv"; a.click();
  }
  return <section className="space-y-4 rounded-2xl border bg-card p-4">
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto flex items-center gap-2 font-display text-lg font-semibold"><Banknote className="size-5 text-primary" />Payout to organizer</h2>
      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLS[s.status]}`}>{PAYOUT_STATUS_LABEL[s.status]}</span>
    </div>
    <p className="text-xs text-muted-foreground">Only fees paid online come to Utsara and are sent to your bank. Cash or counter money stays with you.{d.coveredCount > 0 && " Where the participant paid the convenience fee, no charge is taken from your fee."}</p>
    <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
      <Row k={`Paid online (${d.onlinePayments})`} v={inr(s.gross)} />
      {d.coveredCount > 0 && <Row k={`Convenience fee (${d.coveredCount} paid it)`} v={inr(d.convenienceCollected)} />}
      <Row k={`Payment charges (${d.gatewayFeePercent}%)`} v={"− " + inr(s.gatewayFee)} />
      {s.platformFee > 0 && <Row k={`Service fee (${d.platformFeePercent}%)`} v={"− " + inr(s.platformFee)} />}
      <Row k="Amount for you" v={inr(s.netPayable)} strong />
      <Row k={`Sent so far (${s.installments})`} v={inr(s.disbursed)} />
      <Row k="Still to receive" v={inr(s.balance)} strong />
    </dl>
    {s.netPayable > 0 && <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.min(100, (s.disbursed / s.netPayable) * 100)}%` }} /></div>}

    {d.cancelledCount > 0 && <p className="text-xs text-muted-foreground">Original collections include {inr(d.cancelledCollected)} from {d.cancelledCount} cancelled registrations. Cancellation is not a refund; refunds are made separately by the organizer.</p>}
    <RefundDue eventId={eventId} />
    <Bank d={d} onSaved={refresh} />

    {!d.isPlatformAdmin && d.canEditBank && s.balance > 0 && <div className="flex flex-wrap items-center gap-2">
      <Button disabled={busy || d.bank?.status !== "verified"} onClick={async () => { setBusy(true); try { await reqFn({ data: { eventId } }); toast.success("Payout request sent."); refresh(); } catch (e) { err(e); } finally { setBusy(false); } }}><Send />{d.requestedAt ? "Request again" : "Request payout"}</Button>
      {d.requestedAt && <span className="text-xs text-muted-foreground">Requested on {new Date(d.requestedAt).toLocaleDateString("en-IN")}</span>}
      {!d.bank ? <span className="text-xs text-muted-foreground">Add bank details first.</span> : d.bank.status !== "verified" && <span className="text-xs text-muted-foreground">Request opens after the account is verified.</span>}
    </div>}

    <div>
      <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Payment history</h3>{d.entries.length > 0 && <Button size="sm" variant="outline" onClick={csv}><Download />Download</Button>}</div>
      {d.entries.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No money sent yet.</p> :
        <div className="mt-2 overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="py-1.5">#</th><th>Date</th><th>Mode</th><th>Bank ref (UTR)</th><th className="text-right">Amount</th></tr></thead>
          <tbody className="divide-y">{d.entries.map((e, i) => <tr key={e.id}><td className="py-1.5">{i + 1}</td><td>{new Date(e.paidOn).toLocaleDateString("en-IN")}</td><td>{e.method.toUpperCase()}</td><td className="break-all">{e.utr}{e.note && <span className="block text-xs text-muted-foreground">{e.note}</span>}</td><td className="text-right font-medium">{inr(e.amount)}</td></tr>)}</tbody></table></div>}
    </div>

    {d.isPlatformAdmin && <AdminTools eventId={eventId} balance={s.balance} gateway={d.gatewayFeePercent} platform={d.platformFeePercent} custom={d.customFees} requestedAt={d.requestedAt} onDone={refresh} />}
  </section>;
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className="rounded-md border bg-background px-3 py-2"><dt className="text-xs text-muted-foreground">{k}</dt><dd className={`tabular-nums ${strong ? "text-lg font-semibold" : "font-medium"}`}>{v}</dd></div>;
}

function RefundDue({ eventId }: { eventId: string }) {
  const fetchRefunds = useServerFn(getEventRefunds);
  const q = useInfiniteQuery({
    queryKey: ["refund-due", eventId], initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchRefunds({ data: { eventId, offset: pageParam } }),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
  });
  const rows = q.data?.pages.flatMap((page) => page.rows) ?? [];
  return <section className="space-y-3 rounded-2xl border bg-background p-3" aria-label="Refund due">
    <h3 className="text-sm font-semibold">Refund due{q.data && ` (${q.data.pages[0]?.total ?? 0})`}</h3>
    <p className="text-xs text-muted-foreground">Cancelled paid registrations. Check your refund policy before returning the fee. The convenience fee is not refundable when a participant cancels. This list does not confirm a refund or send money.</p>
    {q.isPending ? <p className="text-sm text-muted-foreground">Loading cancelled payments…</p> : q.isError ? <p className="text-sm text-destructive">Refund records could not be loaded. <Button size="sm" variant="outline" onClick={() => q.refetch()}>Retry</Button></p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No cancelled paid registrations.</p> : <ul className="space-y-2">{rows.map((r) => {
      const amounts = refundAmounts(Number(r.amount_paid_inr), r.convenience_fee_inr == null ? null : Number(r.convenience_fee_inr));
      return <li key={r.participant_id} className="space-y-2 rounded-xl border p-3 text-sm">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><div className="min-w-0"><p className="break-words font-semibold">{r.name}</p><p className="break-all text-xs text-muted-foreground">{r.registration_id} · {r.email}{r.mobile && ` · ${r.mobile}`}</p></div><span className="text-xs text-muted-foreground">Refund due</span></div>
        <dl className="grid grid-cols-2 gap-2"><Row k="Total paid" v={inr(amounts.totalPaid)} /><Row k="Fee · subject to policy" v={inr(amounts.eligibleFee)} />{amounts.nonRefundable > 0 && <Row k="Convenience fee · not refundable" v={inr(amounts.nonRefundable)} />}</dl>
        <p className="break-all text-xs"><span className="text-muted-foreground">Payment ID / reference: </span>{r.payment_reference || "Not recorded — check your payment records"}</p>
        <p className="text-xs text-muted-foreground">{r.payment_mode || "Payment mode not recorded"} · Cancelled {new Date(r.cancelled_at).toLocaleDateString("en-IN")}{r.paid_at && ` · Paid ${new Date(r.paid_at).toLocaleDateString("en-IN")}`}</p>
      </li>;
    })}</ul>}
    {q.hasNextPage && <Button size="sm" variant="outline" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Load more</Button>}
  </section>;
}

const BADGE: Record<string, string> = { verified: "bg-success/15 text-success", pending: "bg-chart-4/20 text-foreground", rejected: "bg-destructive/10 text-destructive" };
const EMPTY = { id: "", label: "", holder: "", account: "", ifsc: "", bankName: "", branch: "", upi: "" };

function Bank({ d, onSaved }: { d: any; onSaved: () => void }) {
  const save = useServerFn(saveBankAccount), manage = useServerFn(manageBankAccount), choose = useServerFn(chooseEventBank), review = useServerFn(reviewBankAccount);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const [ifscInfo, setIfscInfo] = useState("");
  const accounts: any[] = d.accounts ?? [];
  const orgId = d.event.organizationId;
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast.success(ok); onSaved(); } catch (x) { err(x); } finally { setBusy(false); } };
  async function lookupIfsc(code: string) {
    setIfscInfo("");
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) return;
    try { const r = await fetch(`https://ifsc.razorpay.com/${code}`); if (!r.ok) { setIfscInfo("IFSC not found — please check."); return; }
      const j = await r.json(); setIfscInfo(`${j.BANK}, ${j.BRANCH}`); setForm((f) => f && { ...f, bankName: f.bankName || j.BANK, branch: j.BRANCH ?? f.branch }); } catch { /* offline: skip */ }
  }
  return <div className="space-y-2 rounded-2xl border border-dashed p-3 text-sm">
    <div className="flex flex-wrap items-center gap-2"><h3 className="mr-auto font-semibold">Bank account for this event</h3>
      {d.canEditBank && !form && <Button size="sm" variant="outline" onClick={() => { setIfscInfo(""); setForm({ ...EMPTY }); }}><Plus />Add another account</Button>}</div>
    {accounts.length === 0 && !form && <p className="text-muted-foreground">No bank account saved yet. Add one — it will be remembered for your next events.</p>}
    <ul className="space-y-2">{accounts.map((b) => { const sel = d.bank?.id === b.id; return <li key={b.id} className={`rounded-md border p-2.5 ${sel ? "border-primary bg-primary/5" : "bg-background"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="mr-auto flex min-w-0 cursor-pointer items-start gap-2">
          <input type="radio" className="mt-1" checked={sel} disabled={!d.canEditBank || busy} onChange={() => run(() => choose({ data: { eventId: d.event.id, accountId: b.id } }), "This event will use this account.")} />
          <span className="min-w-0"><b>{b.label || b.holder}</b>{b.isPrimary && <span className="ml-1 text-xs text-muted-foreground">(main)</span>}
            <span className="block break-all text-xs text-muted-foreground">{b.holder} · A/c {b.account} · {b.ifsc}{b.bankName && ` · ${b.bankName}`}{b.branch && `, ${b.branch}`}{b.upi && ` · UPI ${b.upi}`}</span></span>
        </label>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[b.status]}`}>{b.status === "verified" ? <ShieldCheck className="size-3" /> : b.status === "pending" ? <Clock className="size-3" /> : <XCircle className="size-3" />}{BANK_STATUS_LABEL[b.status as BankStatus]}</span>
      </div>
      {b.status === "rejected" && b.reviewNote && <p className="mt-1 text-xs text-destructive">Reason: {b.reviewNote}</p>}
      {d.canEditBank && <div className="mt-2 flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => { setIfscInfo(""); setForm({ id: b.id, label: b.label, holder: b.holder, account: "", ifsc: b.ifsc, bankName: b.bankName, branch: b.branch, upi: b.upi }); }}><Pencil />Edit</Button>
        {!b.isPrimary && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => manage({ data: { organizationId: orgId, id: b.id, action: "make_primary" } }), "Set as main account.")}><Star />Make main</Button>}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (confirm("Remove this bank account? Past payment records stay safe.")) run(() => manage({ data: { organizationId: orgId, id: b.id, action: "remove" } }), "Bank account removed."); }}><Trash2 />Remove</Button>
        {d.isPlatformAdmin && b.status !== "verified" && <Button size="sm" disabled={busy} onClick={() => run(() => review({ data: { id: b.id, status: "verified" } }), "Account verified.")}><ShieldCheck />Verify</Button>}
        {d.isPlatformAdmin && b.status !== "rejected" && <Button size="sm" variant="outline" disabled={busy} onClick={() => { const note = prompt("Reason for not accepting (shown to organizer):"); if (note) run(() => review({ data: { id: b.id, status: "rejected", note } }), "Marked as not accepted."); }}><XCircle />Reject</Button>}
      </div>}
    </li>; })}</ul>
    {d.bank && d.bank.status !== "verified" && <p className="rounded-md bg-chart-4/15 p-2 text-xs">Money is sent only to a verified account. Our team checks the account name with the bank and verifies it, usually within 1–2 working days. To help, email a photo of a cancelled cheque or passbook first page to support.</p>}
    {form && <form className="grid gap-2 rounded-2xl border bg-background p-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const { id, ...rest } = form;
      await run(() => save({ data: { organizationId: orgId, eventId: d.event.id, ...(id ? { id } : {}), ...rest } }), id ? "Bank details updated." : "Bank account saved."); setForm(null); }}>
      <p className="text-xs text-muted-foreground sm:col-span-2">{form.id ? "Changing the name, account number or IFSC needs verification again. Please type the full account number." : "Account holder name should match the bank records."}</p>
      <Input placeholder="Short name (e.g. Main account, Seminar fund)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
      <Input required placeholder="Account holder name" value={form.holder} onChange={(e) => setForm({ ...form, holder: e.target.value })} />
      <Input required inputMode="numeric" placeholder="Account number" value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value.replace(/\D/g, "") })} />
      <div><Input required placeholder="IFSC code" value={form.ifsc} onChange={(e) => { const v = e.target.value.toUpperCase().trim(); setForm({ ...form, ifsc: v }); lookupIfsc(v); }} />{ifscInfo && <p className="mt-1 text-xs text-muted-foreground">{ifscInfo}</p>}</div>
      <Input placeholder="Bank name" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
      <Input placeholder="UPI ID (optional)" value={form.upi} onChange={(e) => setForm({ ...form, upi: e.target.value })} />
      <div className="flex gap-2 sm:col-span-2"><Button disabled={busy} type="submit">Save</Button><Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div>
    </form>}
  </div>;
}

function AdminTools({ eventId, balance, gateway, platform, requestedAt, onDone, custom }: { custom: boolean; eventId: string; balance: number; gateway: number; platform: number; requestedAt: string | null; onDone: () => void }) {
  const rec = useServerFn(recordPayout), fees = useServerFn(setPayoutFees);
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ amount: "", method: "neft", utr: "", paidOn: today, note: "" });
  const [g, setG] = useState({ gateway: String(gateway), platform: String(platform) });
  const [busy, setBusy] = useState(false);
  return <div className="space-y-3 rounded-2xl border-2 border-primary/30 bg-primary/5 p-3">
    <p className="text-sm font-semibold">SuperAdmin · record a payment {requestedAt && <span className="font-normal text-muted-foreground">(organizer asked on {new Date(requestedAt).toLocaleDateString("en-IN")})</span>}</p>
    {balance > 0 ? <form className="grid gap-2 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
      try { await rec({ data: { eventId, amount: Number(f.amount), method: f.method as any, utr: f.utr, paidOn: f.paidOn, note: f.note } }); toast.success("Payment recorded."); setF({ ...f, amount: "", utr: "", note: "" }); onDone(); } catch (x) { err(x); } finally { setBusy(false); } }}>
      <div className="flex gap-1"><Input required type="number" step="0.01" min="0.01" max={balance} placeholder={`Amount (max ${balance})`} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /><Button type="button" variant="outline" onClick={() => setF({ ...f, amount: String(balance) })}>Full</Button></div>
      <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{["neft", "rtgs", "imps", "upi", "cheque"].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select>
      <Input required placeholder="UTR / reference no." value={f.utr} onChange={(e) => setF({ ...f, utr: e.target.value })} />
      <Input required type="date" value={f.paidOn} onChange={(e) => setF({ ...f, paidOn: e.target.value })} />
      <Input placeholder="Note (e.g. first part)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      <Button disabled={busy} type="submit">Record payment</Button>
    </form> : <p className="text-sm text-muted-foreground">Nothing left to pay for this event.</p>}
    <form className="flex flex-wrap items-end gap-2 text-sm" onSubmit={async (e) => { e.preventDefault(); try { await fees({ data: { eventId, gateway: Number(g.gateway), platform: Number(g.platform) } }); toast.success("Charges updated."); onDone(); } catch (x) { err(x); } }}>
      <label>Payment charges %<Input className="w-24" type="number" step="0.01" value={g.gateway} onChange={(e) => setG({ ...g, gateway: e.target.value })} /></label>
      <label>Service fee %<Input className="w-24" type="number" step="0.01" value={g.platform} onChange={(e) => setG({ ...g, platform: e.target.value })} /></label>
      <Button size="sm" variant="outline" type="submit">Update charges</Button>
      {custom ? <Button size="sm" variant="ghost" type="button" onClick={async () => { try { await fees({ data: { eventId, gateway: null, platform: null } }); toast.success("Using platform default charges."); onDone(); } catch (x) { err(x); } }}>Use platform default</Button>
        : <span className="text-xs text-muted-foreground">Using platform default (change in Settings)</span>}
    </form>
  </div>;
}
