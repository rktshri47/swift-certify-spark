import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, FileText, LoaderCircle, TrendingUp } from "@/components/icons";
import { getRevenueReport } from "@/lib/platform-admin.functions";
import { useStaffAccess } from "@/components/StaffAccessGate";

export const Route = createFileRoute("/_authenticated/admin/revenue")({
  head: () => ({ meta: [{ title: "Revenue | CerGeMA" }, { name: "description", content: "Platform earnings, month by month, with every payment and invoice." }, { property: "og:title", content: "CerGeMA Revenue" }, { property: "og:description", content: "Platform earnings month by month." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: RevenuePage,
});

const inr = (n: number, dp = 0) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp === 0 ? 0 : 2 });
const KIND: Record<string, string> = { plan: "Plan", recharge: "Credits" };
type D = Awaited<ReturnType<typeof getRevenueReport>>;

function RevenuePage() {
  const { roles } = useStaffAccess();
  const fetchIt = useServerFn(getRevenueReport);
  const allowed = roles.includes("platform_admin");
  const q = useQuery({ queryKey: ["revenue-report"], queryFn: () => fetchIt(), enabled: allowed });
  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <p className="text-xs font-semibold uppercase tracking-wider text-primary">Platform</p>
    <h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">Revenue</h1>
    <p className="mt-1 text-sm text-muted-foreground">Money coming to CerGeMA, after GST and payment charges.</p>
    {!allowed ? <p className="mt-8 text-sm text-muted-foreground">Only the platform SuperAdmin can see this page.</p>
      : q.isLoading ? <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading…</p>
      : q.isError || !q.data ? <p role="alert" className="mt-8 text-sm text-destructive">Revenue could not be loaded.</p>
      : <Body d={q.data} />}
  </main>;
}

function Body({ d }: { d: D }) {
  const [kind, setKind] = useState<"all" | "plan" | "recharge">("all");
  const rows = useMemo(() => d.ledger.filter((l) => kind === "all" || l.kind === kind), [d.ledger, kind]);
  const chart = [...d.months].slice(0, 6).reverse();
  const max = Math.max(1, ...chart.map((m) => m.gross));
  const g = d.thisMonth.growth;
  return <>
    <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-card p-5 sm:col-span-2 lg:col-span-1"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Our earnings (net)</p>
          <p className="mt-2 font-display text-4xl font-semibold text-primary">{inr(d.totals.net)}</p><p className="mt-1 text-xs text-muted-foreground">Last 12 months, after GST & charges</p></div>
        <Kpi label="This month (net)" value={inr(d.thisMonth.net)} sub={g == null ? "No earnings last month to compare" : <span className={`inline-flex items-center gap-0.5 font-semibold ${g >= 0 ? "text-primary" : "text-destructive"}`}>{g >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}{Math.abs(g)}% vs last month</span>} />
        <Kpi label="Total received" value={inr(d.totals.gross)} sub={`GST ${inr(d.totals.gst)} · charges ${inr(d.totals.gatewayFee)}`} />
        <Kpi label="Paying organizations" value={`${d.payingOrgs}`} sub={`of ${d.orgCount} organizations`} />
      </div>
    </section>

    <section className="mt-4 rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex items-baseline justify-between"><h2 className="flex items-center gap-2 font-semibold"><TrendingUp className="size-4 text-primary" />Earnings trend</h2><span className="text-xs text-muted-foreground">Last 6 months · net in colour</span></div>
      <div className="mt-5 flex h-44 items-end gap-3">
        {chart.map((m) => <div key={m.key} className="flex flex-1 flex-col items-center gap-1.5">
          <span className="text-xs font-semibold">{m.net ? inr(m.net) : ""}</span>
          <div className="relative w-full rounded-t-md bg-muted" style={{ height: `${Math.max(3, (m.gross / max) * 128)}px` }}>
            <div className="absolute inset-x-0 bottom-0 rounded-t-md bg-primary" style={{ height: `${m.gross ? (m.net / m.gross) * 100 : 0}%` }} />
          </div>
          <span className="text-xs text-muted-foreground">{m.label}</span>
        </div>)}
      </div>
    </section>

    <section className="mt-4 rounded-lg border bg-card shadow-sm">
      <div className="border-b px-5 py-3"><h2 className="font-semibold">Month by month</h2></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground"><tr className="border-b">
          <th className="px-5 py-2.5 font-medium">Month</th><th className="py-2.5 text-right font-medium">Plans</th><th className="py-2.5 text-right font-medium">Credits</th><th className="py-2.5 text-right font-medium">Commission</th><th className="py-2.5 text-right font-medium">Received</th><th className="py-2.5 text-right font-medium">GST</th><th className="py-2.5 text-right font-medium">Charges</th><th className="px-5 py-2.5 text-right font-medium">Net</th></tr></thead>
        <tbody className="divide-y">{d.months.map((m) => <tr key={m.key} className={m.gross ? "" : "text-muted-foreground"}>
          <td className="px-5 py-2.5 font-medium">{m.label}</td><td className="text-right">{inr(m.plan, 2)}</td><td className="text-right">{inr(m.recharge, 2)}</td><td className="text-right">{inr(m.commission, 2)}</td>
          <td className="text-right">{inr(m.gross, 2)}</td><td className="text-right">{inr(m.gst, 2)}</td><td className="text-right">{inr(m.gatewayFee, 2)}</td><td className="px-5 text-right font-semibold">{inr(m.net, 2)}</td></tr>)}</tbody>
      </table></div>
      <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">Prices include 18% GST. Charges = {d.gatewayFeePercent}% payment fee. Commission = {d.defaultCommission}% of organizer fees collected online ({inr(d.feesCollected)} so far); that fee money itself belongs to organizers and is not our income.</p>
    </section>

    <section className="mt-4 rounded-lg border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3"><h2 className="mr-auto font-semibold">Payments</h2>
        {(["all", "plan", "recharge"] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 text-xs font-medium ${kind === k ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{k === "all" ? "All" : k === "plan" ? "Plans" : "Credits"}</button>)}</div>
      {rows.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground">No payments yet.</p> : <ul className="divide-y">{rows.map((l) => <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{l.org}</p>
          <p className="text-xs text-muted-foreground"><span className="mr-1.5 rounded bg-muted px-1.5 py-0.5 font-medium">{KIND[l.kind]}</span>{l.description} · {new Date(l.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p></div>
        {l.invoiceNumber && <Link to="/admin/invoice/$transactionId" params={{ transactionId: l.id }} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><FileText className="size-3.5" />{l.invoiceNumber}</Link>}
        <div className="w-28 text-right"><p className="font-semibold">{inr(l.amountInr, 2)}</p><p className="text-xs text-muted-foreground">GST {inr(l.gst, 2)}</p></div>
      </li>)}</ul>}
    </section>
  </>;
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: React.ReactNode }) {
  return <div className="bg-card p-5"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-2 font-display text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></div>;
}
