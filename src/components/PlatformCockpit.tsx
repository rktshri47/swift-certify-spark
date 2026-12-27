import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, AlertTriangle, ArrowRight, Building2, CalendarDays, CheckCircle2, FileBadge, IndianRupee, LoaderCircle, ShieldCheck, Users } from "@/components/icons";
import { getPlatformOverview } from "@/lib/platform-admin.functions";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { SettlementsPanel } from "@/components/SettlementsPanel";
import { BankReviewsPanel } from "@/components/BankReviewsPanel";
import { PlatformDirectory } from "@/components/PlatformDirectory";

const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const n = (v: number | null | undefined) => Number(v ?? 0).toLocaleString("en-IN");
const ACTION: Record<string, string> = { platform_settings_updated: "Prices & limits updated", organization_plan_updated: "Organization plan changed", wallet_adjusted: "Wallet balance adjusted", organization_created: "New organization created", organization_verified_changed: "Verification status changed" };
const TIER_ORDER = ["free_community", "pay_per_event", "institutional_pro", "enterprise"];
const TIER_COLOR: Record<string, string> = { free_community: "bg-muted-foreground/40", pay_per_event: "bg-chart-2", institutional_pro: "bg-primary", enterprise: "bg-chart-4" };

export function PlatformCockpit() {
  const fetchIt = useServerFn(getPlatformOverview);
  const q = useQuery({ queryKey: ["platform-overview"], queryFn: () => fetchIt() });
  return <>
    <header className="flex flex-wrap items-end gap-3">
      <div className="mr-auto"><p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary"><ShieldCheck className="size-3.5" />SuperAdmin</p>
        <h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">Platform cockpit</h1>
        <p className="mt-1 text-sm text-muted-foreground">Live health of every organization, event and certificate on CerGeMA.</p></div>
      <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium"><span className="size-2 animate-pulse rounded-full bg-primary" />Platform live</span>
    </header>
    {q.isLoading ? <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading platform summary…</p>
      : q.isError || !q.data ? <p role="alert" className="mt-6 text-sm text-destructive">Platform summary could not be loaded.</p>
      : <Body d={q.data} />}
    <BankReviewsPanel />
    <SettlementsPanel />
    <PlatformDirectory />
  </>;
}

type D = Awaited<ReturnType<typeof getPlatformOverview>>;

function Body({ d }: { d: D }) {
  const paid = d.orgCount - (d.tiers["free_community"] ?? 0);
  const kpis = [
    { l: "Organizations", v: n(d.orgCount), s: `${paid} paid · ${d.unverified} awaiting verification`, i: Building2 },
    { l: "Events", v: n(d.eventCount), s: `${d.liveEvents} live now · ${n(d.participants)} participants`, i: CalendarDays },
    { l: "Certificates issued", v: n(d.certsAll), s: `+${n(d.certsMonth)} this month`, i: FileBadge },
    { l: "Recharges this month", v: `₹${n(d.revenueInr)}`, s: `${n(d.walletTotal)} credits held in wallets`, i: IndianRupee },
  ];
  const max = Math.max(1, ...(d.trend ?? []).map((t) => t.count));
  const alerts = d.lowBalance.length + d.leads.length;
  return <>
    <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((k) => <div key={k.l} className="relative overflow-hidden rounded-2xl border bg-card p-5 shadow-sm">
        <div className="absolute inset-x-0 top-0 h-1 bg-primary/70" />
        <div className="flex items-center justify-between"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{k.l}</p>
          <span className="grid size-8 place-items-center rounded-md bg-primary/10 text-primary"><k.i className="size-4" /></span></div>
        <p className="mt-3 font-display text-3xl font-semibold">{k.v}</p>
        <p className="mt-1 text-xs text-muted-foreground">{k.s}</p>
      </div>)}
    </section>

    <section className="mt-4 grid gap-4 lg:grid-cols-5">
      <div className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-3">
        <div className="flex items-baseline justify-between"><h2 className="font-semibold">Certificates issued</h2><span className="text-xs text-muted-foreground">Last 6 months</span></div>
        <div className="mt-5 flex h-40 items-end gap-3">
          {(d.trend ?? []).map((t) => <div key={t.label} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-xs font-semibold">{t.count ? n(t.count) : ""}</span>
            <div className="w-full rounded-t-md bg-primary/80 transition-all" style={{ height: `${Math.max(3, (t.count / max) * 120)}px` }} />
            <span className="text-xs text-muted-foreground">{t.label}</span>
          </div>)}
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
        <h2 className="font-semibold">Plan mix</h2><p className="text-xs text-muted-foreground">How organizations are spread across plans</p>
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-muted">
          {TIER_ORDER.map((t) => (d.tiers[t] ?? 0) > 0 && <div key={t} className={TIER_COLOR[t]} style={{ width: `${((d.tiers[t] ?? 0) / Math.max(1, d.orgCount)) * 100}%` }} />)}
        </div>
        <ul className="mt-4 space-y-2">{TIER_ORDER.map((t) => { const c = d.tiers[t] ?? 0; return <li key={t} className="flex items-center gap-2 text-sm">
          <span className={`size-2.5 rounded-full ${TIER_COLOR[t]}`} /><span className="mr-auto">{TIER_LABEL[t] ?? t}</span>
          <b>{c}</b><span className="w-10 text-right text-xs text-muted-foreground">{d.orgCount ? Math.round((c / d.orgCount) * 100) : 0}%</span></li>; })}</ul>
      </div>
    </section>

    <section className="mt-4 grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2"><AlertTriangle className="size-4 text-primary" /><h2 className="mr-auto font-semibold">Action center</h2>{alerts > 0 && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">{alerts}</span>}</div>
        {alerts === 0 ? <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-primary" />Nothing needs your attention right now.</p>
          : <ul className="mt-3 divide-y">
            {d.leads.map((l) => <li key={l.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="grid size-7 place-items-center rounded-md bg-primary/10 text-primary"><Users className="size-3.5" /></span>
              <span className="mr-auto min-w-0"><span className="block truncate font-medium">{l.institution_name}</span><span className="text-xs text-muted-foreground">New enterprise enquiry · {fmt(l.created_at)}</span></span></li>)}
            {d.lowBalance.map((o) => <li key={o.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="grid size-7 place-items-center rounded-md bg-destructive/10 text-destructive"><AlertTriangle className="size-3.5" /></span>
              <span className="mr-auto min-w-0"><span className="block truncate font-medium">{o.name}</span><span className="text-xs text-muted-foreground">Low wallet · {o.balance} credits left</span></span>
              <Link to="/admin/wallet" className="text-xs font-medium text-primary">Top up <ArrowRight className="inline size-3" /></Link></li>)}
          </ul>}
      </div>
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2"><Activity className="size-4 text-primary" /><h2 className="font-semibold">Recent activity</h2></div>
        {d.audit.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No activity yet.</p>
          : <ol className="mt-3 space-y-3 border-l pl-4">{d.audit.map((a) => <li key={a.id} className="relative text-sm">
            <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-card bg-primary" />
            <span className="font-medium">{ACTION[a.action] ?? a.action.replace(/_/g, " ")}</span><span className="ml-2 text-xs text-muted-foreground">{fmt(a.created_at)}</span></li>)}</ol>}
      </div>
    </section>
  </>;
}
