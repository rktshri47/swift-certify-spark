import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Printer } from "@phosphor-icons/react";
import { entryDay, financeKey, rupees } from "@/components/FinancePanel";
import { RowsSkeleton } from "@/components/PageEnter";
import { Button } from "@/components/ui/button";
import { eventDateRange } from "@/lib/event-dates";
import { categoryLabel, financeSummary, modeLabel, sortEntries, type MoneyEntry } from "@/lib/event-finance";
import { getEventFinance } from "@/lib/event-finance.functions";

export const Route = createFileRoute("/_authenticated/admin/finance/$eventId")({
  head: () => ({ meta: [{ title: "Finance report | Utsara" }, { name: "description", content: "Income, expenses and balance of one event, ready for the accounts office." }, { property: "og:title", content: "Finance report | Utsara" }, { property: "og:description", content: "Income and expense report for an event." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: FinanceReport,
});

function FinanceReport() {
  const { eventId } = Route.useParams();
  const load = useServerFn(getEventFinance);
  const q = useQuery({ queryKey: financeKey(eventId), queryFn: () => load({ data: { eventId } }), refetchOnMount: "always" });
  // The print rules for the invoice sheet print this page the same way: only the sheet, on A4.
  useEffect(() => { document.body.classList.add("print-invoice"); return () => document.body.classList.remove("print-invoice"); }, []);
  const d = q.data, s = d && financeSummary(d);
  return <main className="mx-auto w-full max-w-4xl px-4 pt-5 pb-24 sm:px-6 lg:pt-8">
    <div className="flex flex-wrap items-center gap-2"><Button asChild variant="ghost" size="sm"><Link to="/admin/hub/$eventId" params={{ eventId }} search={{ tab: "accounts" }}><ArrowLeft/>Finance</Link></Button><span className="flex-1"/>
      {d && <Button onClick={() => window.print()}><Printer/>Download / Print PDF</Button>}</div>
    {d && <p className="mt-2 text-xs text-muted-foreground">In the print window choose “Save as PDF” to download.</p>}
    {q.isLoading ? <RowsSkeleton className="mt-8"/> : !d || !s ? <p role="alert" className="mt-8 text-sm text-destructive">This report could not be opened.</p> :
      <article id="invoice-sheet" className="mt-4 rounded-md border bg-card p-6 text-sm text-card-foreground sm:p-8">
        <header className="border-b pb-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Income and expense report</p>
          <h1 className="mt-1 break-words font-display text-2xl font-semibold">{d.event.title}</h1>
          <p className="mt-1 text-muted-foreground">{[d.event.organizationName, eventDateRange(d.event.startDate, d.event.endDate), d.event.venue].filter(Boolean).join(" · ")}</p></header>
        <div className="grid gap-6 border-b py-4 sm:grid-cols-2 print:grid-cols-2">
          <Side title="Income" total={s.moneyIn} rows={[["Participant fees, online", s.feesOnline], ["Participant fees, cash or counter", s.feesOffline], ...s.incomeByCategory.map((c): [string, number] => [c.label, c.amount])]}/>
          <Side title="Expenses" total={s.moneyOut} rows={[...s.expenseByCategory.map((c): [string, number] => [c.label, c.amount]), ["Online payment charges", s.paymentCharges]]}/>
        </div>
        <p className="flex justify-between py-4 text-base font-semibold"><span>{s.balance < 0 ? "Short by" : "Balance"}</span><span className="tabular-nums">{rupees(Math.abs(s.balance))}</span></p>
        <Entries title="Income entries" list={sortEntries(d.entries.filter((e) => e.kind === "income"))}/>
        <Entries title="Expense entries" list={sortEntries(d.entries.filter((e) => e.kind === "expense"))}/>
        <div className="mt-14 grid grid-cols-3 gap-6 break-inside-avoid text-center text-xs">{["Prepared by", "Treasurer", "Faculty in charge"].map((l) => <p key={l} className="border-t pt-1.5">{l}</p>)}</div>
        <footer className="mt-6 border-t pt-3 text-[11px] text-muted-foreground">Participant fees and payment charges come from Utsara's records. Other entries were typed by the organizer. Made on {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })} with Utsara.</footer>
      </article>}
  </main>;
}

function Side({ title, rows, total }: { title: string; rows: [string, number][]; total: number }) {
  return <section className="flex flex-col"><h2 className="font-semibold">{title}</h2><dl className="mt-2 flex-1 space-y-1">{rows.filter(([, n]) => n > 0).map(([l, n]) => <div key={l} className="flex justify-between gap-3"><dt>{l}</dt><dd className="tabular-nums">{rupees(n)}</dd></div>)}</dl>
    <p className="mt-2 flex justify-between border-t pt-2 font-semibold"><span>Total</span><span className="tabular-nums">{rupees(total)}</span></p></section>;
}

function Entries({ title, list }: { title: string; list: MoneyEntry[] }) {
  if (!list.length) return null;
  return <section className="mt-4"><h2 className="font-semibold">{title}</h2><div className="overflow-x-auto"><table className="mt-2 w-full text-left text-xs"><thead><tr className="border-b text-muted-foreground"><th className="py-1.5 pr-2">Date</th><th className="pr-2">Details</th><th className="pr-2">Category</th><th className="pr-2">Mode</th><th className="pr-2">Bill</th><th className="text-right">Amount</th></tr></thead>
    <tbody>{list.map((e) => <tr key={e.id} className="break-inside-avoid border-b align-top"><td className="whitespace-nowrap py-1.5 pr-2">{entryDay(e.date)}</td><td className="pr-2 py-1.5"><span className="break-words">{e.title}</span>{(e.party || e.handledBy) && <span className="block text-muted-foreground">{[e.party, e.handledBy && `by ${e.handledBy}`].filter(Boolean).join(" · ")}</span>}</td><td className="pr-2 py-1.5">{categoryLabel(e.kind, e.category)}</td><td className="pr-2 py-1.5">{modeLabel(e.mode)}</td><td className="pr-2 py-1.5">{e.hasBill ? "Yes" : "No"}</td><td className="whitespace-nowrap py-1.5 text-right tabular-nums">{rupees(e.amount)}</td></tr>)}</tbody></table></div></section>;
}
