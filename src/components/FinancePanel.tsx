import { useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, CircleNotch, DotsThreeVertical, DownloadSimple, FileText, Paperclip, PencilSimple, Plus, Printer, Trash } from "@phosphor-icons/react";
import { RowsSkeleton } from "@/components/PageEnter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { categoriesFor, categoryLabel, expenseCsv, financeCsv, financeSummary, MAX_BILL_BYTES, modeLabel, MONEY_MODES, type MoneyEntry, type MoneyKind } from "@/lib/event-finance";
import { deleteMoneyEntry, getEventFinance, openBill, saveMoneyEntry } from "@/lib/event-finance.functions";
import { shrinkPhoto } from "@/lib/photo-shrink";

export const financeKey = (eventId: string) => ["event-finance", eventId];
export const rupees = (n: number) => `${n < 0 ? "− " : ""}₹${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const entryDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const fail = (e: unknown) => toast.error(e instanceof Error && e.message.length < 120 ? e.message : "Something went wrong. Please try again.");

/** Everything that came in and went out for one event, with bills and a report for the college accounts office. */
export function FinancePanel({ eventId }: { eventId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(getEventFinance), remove = useServerFn(deleteMoneyEntry), bill = useServerFn(openBill);
  const q = useQuery({ queryKey: financeKey(eventId), queryFn: () => load({ data: { eventId } }), refetchOnMount: "always" });
  const [form, setForm] = useState<{ kind: MoneyKind; entry?: MoneyEntry } | null>(null);
  const [show, setShow] = useState<"all" | MoneyKind>("all");
  if (q.isLoading) return <RowsSkeleton rows={3} className=""/>;
  if (!q.data) return <p role="alert" className="text-sm text-destructive">The event's accounts could not be loaded. Please refresh the page.</p>;
  const d = q.data, s = financeSummary(d);
  const refresh = () => qc.invalidateQueries({ queryKey: financeKey(eventId) });
  const list = d.entries.filter((e) => show === "all" || e.kind === show);
  const spentOn = [...s.expenseByCategory.map((c) => ({ label: c.label, amount: c.amount })), ...(s.paymentCharges > 0 ? [{ label: "Online payment charges", amount: s.paymentCharges }] : [])].sort((a, b) => b.amount - a.amount);

  async function onDelete(e: MoneyEntry) {
    if (!confirm(`Delete "${e.title}" (${rupees(e.amount)})?${e.hasBill ? " Its bill is deleted too." : ""}`)) return;
    try { const r = await remove({ data: { eventId, id: e.id } }); if (r.ok) toast.success("Entry deleted."); else toast.error(r.message); await refresh(); } catch (x) { fail(x); }
  }
  async function onBill(e: MoneyEntry) {
    // Opened before the request: browsers block a new tab that appears after waiting.
    const tab = window.open("", "_blank");
    try { const r = await bill({ data: { eventId, id: e.id } }); if (!r.ok) { tab?.close(); toast.error(r.message); } else if (tab) { tab.opener = null; tab.location.href = r.url; } else window.location.href = r.url; }
    catch (x) { tab?.close(); fail(x); }
  }
  function download(csv: string, name: string) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${d.event.slug}-${name}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
      <Figure label="Money in" value={rupees(s.moneyIn)} sub={`Fees ${rupees(s.fees)} · other ${rupees(s.otherIncome)}`}/>
      <Figure label="Money out" value={rupees(s.moneyOut)} sub={s.paymentCharges > 0 ? `Includes ${rupees(s.paymentCharges)} payment charges` : "All expenses so far"}/>
      <Figure label={s.balance < 0 ? "Short by" : "Balance left"} value={rupees(Math.abs(s.balance))} sub={s.balance < 0 ? "More spent than received" : "Money in minus money out"} tone={s.balance < 0 ? "text-destructive" : "text-success"} className="col-span-2 lg:col-span-1"/>
    </div>

    <section className="rounded-2xl border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto w-full text-base font-semibold sm:w-auto">Income and expenses</h2>
        <Button size="sm" variant="outline" onClick={() => setForm({ kind: "income" })}><Plus/>Add income</Button>
        <Button size="sm" onClick={() => setForm({ kind: "expense" })}><Plus/>Add expense</Button>
      </div>
      {d.entries.length === 0 ? <div className="mt-4 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground"><p className="font-medium text-foreground">Nothing added yet</p><p className="mt-1">Add each bill as you pay it, and any sponsor or college money. Participant fees are counted for you.</p></div> : <>
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Show">
          {([["all", "All"], ["expense", "Expenses"], ["income", "Income"]] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`rounded-full border px-3 py-1 text-xs font-medium ${show === k ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"}`}>{label}</button>)}
          {s.withoutBill > 0 && <span className="ml-auto text-xs text-muted-foreground">{s.withoutBill} {s.withoutBill === 1 ? "expense has" : "expenses have"} no bill</span>}
        </div>
        {list.length === 0 && <p className="mt-4 text-sm text-muted-foreground">Nothing here yet.</p>}
        <ul className="mt-2 divide-y">{list.map((e) => <li key={e.id} className="flex items-center gap-3 py-3">
          <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full ${e.kind === "income" ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>{e.kind === "income" ? <ArrowDownLeft className="size-4"/> : <ArrowUpRight className="size-4"/>}</span>
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{e.title}</p>
            <p className="break-words text-xs text-muted-foreground">{[categoryLabel(e.kind, e.category), entryDay(e.date), e.party, e.handledBy && `by ${e.handledBy}`, modeLabel(e.mode)].filter(Boolean).join(" · ")}</p>
            {e.hasBill && <button type="button" onClick={() => void onBill(e)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Paperclip className="size-3.5"/>View bill</button>}</div>
          <p className={`shrink-0 text-sm font-semibold tabular-nums ${e.kind === "income" ? "text-success" : ""}`}>{e.kind === "income" ? "+ " : "− "}{rupees(e.amount)}</p>
          <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`Options for ${e.title}`}><DotsThreeVertical weight="bold"/></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setForm({ kind: e.kind, entry: e })}><PencilSimple/>Edit</DropdownMenuItem><DropdownMenuItem className="text-destructive" onSelect={() => void onDelete(e)}><Trash/>Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </li>)}</ul></>}
    </section>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border bg-card p-4 md:p-6"><h2 className="text-base font-semibold">Where the money went</h2>
        {spentOn.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No expenses yet.</p> : <ul className="mt-3 space-y-3">{spentOn.map((c) => <li key={c.label} className="text-sm"><div className="flex justify-between gap-3"><span>{c.label}</span><span className="font-medium tabular-nums">{rupees(c.amount)} <span className="font-normal text-muted-foreground">· {Math.round((c.amount / s.moneyOut) * 100)}%</span></span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(c.amount / (spentOn[0]?.amount || 1)) * 100}%` }}/></div></li>)}</ul>}
      </section>
      <section className="rounded-2xl border bg-card p-4 md:p-6"><h2 className="text-base font-semibold">Utsara credits used</h2>
        {d.credits.credits === 0 ? <p className="mt-3 text-sm text-muted-foreground">No credits used on this event yet.</p> : <>
          <p className="mt-2 font-display text-xl font-semibold">{d.credits.credits.toLocaleString("en-IN")} credits{d.credits.approxInr != null && <span className="text-sm font-normal text-muted-foreground"> · about {rupees(d.credits.approxInr)}</span>}</p>
          <ul className="mt-2 divide-y text-sm">{d.credits.lines.map((l) => <li key={l.label} className="flex justify-between gap-3 py-2"><span>{l.label} <span className="text-muted-foreground">× {l.count}</span></span><span className="font-medium tabular-nums">{l.credits}</span></li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Not part of the balance above. If this event paid for a recharge or an Event Pass, add it as an expense under "Utsara pass or credits".</p></>}
      </section>
    </div>

    <div className="flex flex-wrap gap-2">
      <Button asChild><Link to="/admin/finance/$eventId" params={{ eventId }}><Printer/>Report for accounts office (PDF)</Link></Button>
      <Button variant="outline" disabled={!d.entries.some((e) => e.kind === "expense")} onClick={() => download(expenseCsv(d.event.title, d.entries), "expenses")}><DownloadSimple/>Expense sheet (Excel)</Button>
      <Button variant="outline" onClick={() => download(financeCsv(d.event.title, s, d.entries), "accounts")}><DownloadSimple/>Full accounts (Excel)</Button>
    </div>
    {form && <EntryForm key={form.entry?.id ?? form.kind} eventId={eventId} kind={form.kind} entry={form.entry} onClose={() => setForm(null)} onSaved={refresh}/>}
  </div>;
}

function Figure({ label, value, sub, tone = "", className = "" }: { label: string; value: string; sub: string; tone?: string; className?: string }) {
  return <div className={`min-w-0 rounded-2xl border bg-card p-4 ${className}`}><p className="text-sm text-muted-foreground">{label}</p><p className={`mt-1 break-words font-display text-xl font-semibold tabular-nums md:text-2xl ${tone}`}>{value}</p><p className="mt-0.5 text-xs text-muted-foreground">{sub}</p></div>;
}

const field = "h-9 w-full rounded-md border bg-background px-2 text-sm";

function EntryForm({ eventId, kind, entry, onClose, onSaved }: { eventId: string; kind: MoneyKind; entry: MoneyEntry | undefined; onClose: () => void; onSaved: () => Promise<void> }) {
  const save = useServerFn(saveMoneyEntry);
  const spend = kind === "expense";
  const [f, setF] = useState({ title: entry?.title ?? "", amount: entry ? String(entry.amount) : "", category: entry?.category ?? "", date: entry?.date ?? todayIst(), party: entry?.party ?? "", handledBy: entry?.handledBy ?? "", mode: entry?.mode ?? "upi" });
  const [file, setFile] = useState<File | null>(null); const [dropBill, setDropBill] = useState(false);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try {
      let billBase64: string | undefined;
      if (file?.type === "application/pdf") {
        if (file.size > MAX_BILL_BYTES) { setMsg("Bills must be under 3 MB."); return; }
        billBase64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(file); });
      } else if (file) {
        // Large enough to read the small print, small enough for a phone connection.
        try { billBase64 = await shrinkPhoto(file, 1600); } catch { setMsg("This picture could not be read. Please use a JPG, PNG or PDF."); return; }
      }
      const r = await save({ data: { eventId, ...(entry ? { id: entry.id } : {}), kind, category: f.category, title: f.title, amount: Number(f.amount), date: f.date, party: f.party, handledBy: f.handledBy, mode: f.mode as keyof typeof MONEY_MODES, removeBill: dropBill, ...(billBase64 ? { billBase64 } : {}) } });
      if (!r.ok) { setMsg(r.message); return; }
      toast.success(entry ? "Entry updated." : spend ? "Expense added." : "Income added."); await onSaved(); onClose();
    } catch { setMsg("This entry could not be saved. Please check the details and try again."); } finally { setBusy(false); }
  }

  return <Dialog open onOpenChange={(v) => { if (!v && !busy) onClose(); }}><DialogContent className="max-h-[90vh] overflow-auto" aria-describedby={undefined}>
    <DialogHeader><DialogTitle>{entry ? "Edit" : "Add"} {spend ? "expense" : "income"}</DialogTitle></DialogHeader>
    <form className="grid gap-3 text-sm sm:grid-cols-2" onSubmit={(e) => void submit(e)}>
      <label className="space-y-1 sm:col-span-2"><span>{spend ? "What was it for?" : "What is it?"}</span><Input required autoFocus maxLength={160} value={f.title} onChange={set("title")} placeholder={spend ? "Lunch for 120 people" : "Title sponsor, first part"}/></label>
      <label className="space-y-1"><span>Amount (₹)</span><Input required type="number" inputMode="decimal" min="0.01" max="99999999" step="0.01" value={f.amount} onChange={set("amount")}/></label>
      <label className="space-y-1"><span>Category</span><select required className={field} value={f.category} onChange={set("category")}><option value="">Choose…</option>{Object.entries(categoriesFor(kind)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="space-y-1"><span>Date</span><Input required type="date" value={f.date} onChange={set("date")}/></label>
      <label className="space-y-1"><span>Payment mode</span><select className={field} value={f.mode} onChange={set("mode")}>{Object.entries(MONEY_MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="space-y-1"><span>{spend ? "Paid to" : "Received from"} (optional)</span><Input maxLength={120} value={f.party} onChange={set("party")} placeholder={spend ? "Shop or vendor" : "Sponsor or department"}/></label>
      <label className="space-y-1"><span>Handled by (optional)</span><Input maxLength={120} value={f.handledBy} onChange={set("handledBy")} placeholder="Team member's name"/></label>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed p-3 sm:col-span-2">
        <FileText className="size-5 text-muted-foreground"/><span className="min-w-0 flex-1 truncate">{file ? file.name : entry?.hasBill && !dropBill ? "Bill attached" : spend ? "Bill or receipt (optional)" : "Receipt or letter (optional)"}</span>
        <input ref={pick} type="file" hidden accept="image/*,application/pdf" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }}/>
        {(file || (entry?.hasBill && !dropBill)) && <Button type="button" size="sm" variant="ghost" onClick={() => { if (file) setFile(null); else setDropBill(true); }}>Remove</Button>}
        <Button type="button" size="sm" variant="outline" onClick={() => pick.current?.click()}><Paperclip/>{file || (entry?.hasBill && !dropBill) ? "Change" : "Photo or PDF"}</Button>
      </div>
      {msg && <p role="alert" className="text-destructive sm:col-span-2">{msg}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <CircleNotch className="animate-spin"/>}{entry ? "Save changes" : spend ? "Add expense" : "Add income"}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
