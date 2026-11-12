import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Banknote, Download, LoaderCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getEventPayout, recordPayout, requestPayout, saveBankAccount, setPayoutFees } from "@/lib/payout.functions";
import { PAYOUT_STATUS_LABEL } from "@/lib/payout-ledger";

const inr = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const STATUS_CLS: Record<string, string> = { settled: "bg-primary/15 text-primary", partial: "bg-chart-4/20 text-foreground", pending: "bg-destructive/10 text-destructive", nothing_due: "bg-muted text-muted-foreground" };
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

export function PayoutPanel({ eventId }: { eventId: string }) {
  const qc = useQueryClient();
  const fetchIt = useServerFn(getEventPayout);
  const q = useQuery({ queryKey: ["payout", eventId], queryFn: () => fetchIt({ data: { eventId } }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["payout", eventId] }); qc.invalidateQueries({ queryKey: ["settlements"] }); };
  const reqFn = useServerFn(requestPayout);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading payout…</p>;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">Payout details could not be loaded.</p>;
  const d = q.data, s = d.summary;
  function csv() {
    const lines = [["#", "Date", "Amount (INR)", "Method", "UTR / Ref", "Note"].join(","), ...d.entries.map((e, i) => [i + 1, e.paidOn, e.amount, e.method.toUpperCase(), e.utr, `"${e.note.replace(/"/g, '""')}"`].join(",")),
      "", `Online collected,${s.gross}`, `Gateway fee (${d.gatewayFeePercent}%),${s.gatewayFee}`, `Platform fee (${d.platformFeePercent}%),${s.platformFee}`, `Net payable,${s.netPayable}`, `Paid so far,${s.disbursed}`, `Balance due,${s.balance}`];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv" })); a.download = "payout-ledger.csv"; a.click();
  }
  return <section className="space-y-4 rounded-lg border bg-card p-4">
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto flex items-center gap-2 font-display text-lg font-semibold"><Banknote className="size-5 text-primary" />Payout to organizer</h2>
      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLS[s.status]}`}>{PAYOUT_STATUS_LABEL[s.status]}</span>
    </div>
    <p className="text-xs text-muted-foreground">Only fees paid online come to CerGeMA and are sent to your bank. Cash or counter money stays with you.</p>
    <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
      <Row k={`Paid online (${d.onlinePayments})`} v={inr(s.gross)} />
      <Row k={`Payment charges (${d.gatewayFeePercent}%)`} v={"− " + inr(s.gatewayFee)} />
      {s.platformFee > 0 && <Row k={`Service fee (${d.platformFeePercent}%)`} v={"− " + inr(s.platformFee)} />}
      <Row k="Amount for you" v={inr(s.netPayable)} strong />
      <Row k={`Sent so far (${s.installments})`} v={inr(s.disbursed)} />
      <Row k="Still to receive" v={inr(s.balance)} strong />
    </dl>
    {s.netPayable > 0 && <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.min(100, (s.disbursed / s.netPayable) * 100)}%` }} /></div>}

    <Bank d={d} onSaved={refresh} />

    {!d.isPlatformAdmin && d.canEditBank && s.balance > 0 && <div className="flex flex-wrap items-center gap-2">
      <Button disabled={busy || !d.bank} onClick={async () => { setBusy(true); try { await reqFn({ data: { eventId } }); toast.success("Payout request sent."); refresh(); } catch (e) { err(e); } finally { setBusy(false); } }}><Send />{d.requestedAt ? "Request again" : "Request payout"}</Button>
      {d.requestedAt && <span className="text-xs text-muted-foreground">Requested on {new Date(d.requestedAt).toLocaleDateString("en-IN")}</span>}
      {!d.bank && <span className="text-xs text-muted-foreground">Add bank details first.</span>}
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

function Bank({ d, onSaved }: { d: any; onSaved: () => void }) {
  const save = useServerFn(saveBankAccount);
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ holder: "", account: "", ifsc: "", bankName: "", upi: "" });
  const [busy, setBusy] = useState(false);
  if (!edit) return <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-3 text-sm">
    {d.bank ? <span className="mr-auto"><b>{d.bank.holder}</b> · A/c {d.bank.account} · {d.bank.ifsc}{d.bank.bankName && ` · ${d.bank.bankName}`}{d.bank.upi && ` · UPI ${d.bank.upi}`}</span> : <span className="mr-auto text-muted-foreground">No bank account added for payouts.</span>}
    {d.canEditBank && <Button size="sm" variant="outline" onClick={() => { setF({ holder: d.bank?.holder ?? "", account: "", ifsc: d.bank?.ifsc ?? "", bankName: d.bank?.bankName ?? "", upi: d.bank?.upi ?? "" }); setEdit(true); }}>{d.bank ? "Change" : "Add bank details"}</Button>}
  </div>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return <form className="grid gap-2 rounded-md border p-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
    try { await save({ data: { organizationId: d.event.organizationId, ...f } }); toast.success("Bank details saved."); setEdit(false); onSaved(); } catch (x) { err(x); } finally { setBusy(false); } }}>
    <Input required placeholder="Account holder name" value={f.holder} onChange={set("holder")} />
    <Input required inputMode="numeric" placeholder="Account number" value={f.account} onChange={set("account")} />
    <Input required placeholder="IFSC code" value={f.ifsc} onChange={set("ifsc")} />
    <Input placeholder="Bank name (optional)" value={f.bankName} onChange={set("bankName")} />
    <Input placeholder="UPI ID (optional)" value={f.upi} onChange={set("upi")} />
    <div className="flex gap-2"><Button disabled={busy} type="submit">Save</Button><Button type="button" variant="ghost" onClick={() => setEdit(false)}>Cancel</Button></div>
  </form>;
}

function AdminTools({ eventId, balance, gateway, platform, requestedAt, onDone, custom }: { custom: boolean; eventId: string; balance: number; gateway: number; platform: number; requestedAt: string | null; onDone: () => void }) {
  const rec = useServerFn(recordPayout), fees = useServerFn(setPayoutFees);
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ amount: "", method: "neft", utr: "", paidOn: today, note: "" });
  const [g, setG] = useState({ gateway: String(gateway), platform: String(platform) });
  const [busy, setBusy] = useState(false);
  return <div className="space-y-3 rounded-md border-2 border-primary/30 bg-primary/5 p-3">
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
