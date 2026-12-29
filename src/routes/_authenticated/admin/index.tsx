import { PageTitle } from "@/components/PageTitle";
import { eventDateRange } from "@/lib/event-dates";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { TIER_LABEL, UpgradeDialog } from "@/components/OrgDialogs";
import { PlatformCockpit } from "@/components/PlatformCockpit";
import { QuotaBanner } from "@/components/QuotaBanner";
import { CalendarDots, CaretRight, Certificate, CurrencyInr, Gauge, HandWaving, MapPin, Plus, Scan, SealCheck, Ticket, UsersThree, Wallet, Lightning } from "@phosphor-icons/react";
import { FirstEventGuide } from "@/components/FirstEventGuide";
import { PanelSkeleton } from "@/components/PageEnter";
import { StatTile } from "@/components/StatTile";
import { TrendPanel } from "@/components/TrendPanel";
import { trendTotals } from "@/lib/org-trend";
import { Button } from "@/components/ui/button";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { getOrgOverview, getOrgTrend } from "@/lib/staff-data.functions";
import { planDay } from "@/lib/plan-validity";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Organization overview | Utsara" }, { name: "description", content: "All events, attendance, certificates and credits of your organization." }, { property: "og:title", content: "Utsara Organization Overview" }, { property: "og:description", content: "All events and totals of your organization at a glance." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});


function Dashboard() {
  const [orgId] = useActiveOrgId(); const [upgrade, setUpgrade] = useState(false);
  const { roles } = useStaffAccess();
  const navigate = useNavigate();
  const volunteer = roles.length > 0 && roles.every((r) => r === "volunteer");
  const canBuy = roles.some((r) => r === "platform_admin" || r === "org_admin" || r === "event_manager");
  const canWallet = roles.some((r) => r === "platform_admin" || r === "org_admin");
  // SuperAdmin with no specific organization chosen always sees the whole platform, never the alphabetically first org.
  const isPlatform = roles.includes("platform_admin") && (!orgId || orgId === PLATFORM_SCOPE);
  const enabled = !isPlatform;
  const q = useQuery({ queryKey: ["org-overview", orgId], queryFn: () => getOrgOverview({ data: { organizationId: orgId } }), enabled });
  const d = q.data?.org;
  const trendQ = useQuery({ queryKey: ["org-trend", d?.id], queryFn: () => getOrgTrend({ data: { organizationId: d?.id ?? "" } }), enabled: Boolean(d) });
  const money = trendQ.data?.seesMoney ?? false;
  if (isPlatform) return <main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <PlatformCockpit />
  </main>;
  const top = d?.recent.find((e) => e.status !== "completed") ?? d?.recent[0];
  const others = d?.recent.filter((e) => e.id !== top?.id).slice(0, 4) ?? [];
  const newEvent = () => void navigate({ to: "/admin/events", search: { eventId: "new" } });
  const isNew = !volunteer && d?.totalEvents === 0;
  const STATUS: Record<string, string> = { live: "Live", upcoming: "Upcoming", draft: "Draft", completed: "Completed" };
  return <main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:items-end sm:justify-between">
      <div className="min-w-0"><PageTitle after={<HandWaving weight="duotone" className="ml-3 inline-block size-8 shrink-0 align-[-0.15em] text-tile-orange"/>}>Welcome back</PageTitle>
        {d && <p className="mt-1 truncate text-sm text-muted-foreground">{d.name}</p>}
        {d && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"><SealCheck weight="duotone" className="size-4" />{TIER_LABEL[d.tier] ?? d.tier} plan</span>
          {d.plan.state !== "none" && <span className={`text-xs ${d.plan.state === "active" ? "text-muted-foreground" : "font-medium text-destructive"}`}>{d.plan.state === "expired" ? `${TIER_LABEL[d.plan.plan ?? ""] ?? "Plan"} ended ${planDay(d.plan.validTill)}` : `Valid till ${planDay(d.plan.validTill)}`}</span>}
          {canBuy && (d.tier === "institutional_pro" ? d.plan.state === "ending" : d.tier !== "enterprise") && <Button size="sm" variant="outline" className="h-7" onClick={() => setUpgrade(true)}><Lightning weight="fill" />{d.plan.state === "none" ? "Upgrade" : "Renew"}</Button>}
          {canBuy && d.tier === "enterprise" && d.plan.state === "ending" && <Button asChild size="sm" variant="outline" className="h-7"><a href="/enterprise">Renew</a></Button>}</div>}
      </div>
      {!volunteer && !isNew && <Button className="shrink-0" onClick={() => void navigate({ to: "/admin/events", search: { eventId: "new" } })}><Plus /><span className="hidden sm:inline">New event</span><span className="sm:hidden">New</span></Button>}
    </header>
    {upgrade && d && <UpgradeDialog org={{ id: d.id, name: d.name, tier: d.tier }} validTill={d.plan.validTill} onClose={() => setUpgrade(false)} />}
    {q.isLoading ? <PanelSkeleton/> : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Overview could not be loaded.</p> : !d ? <p className="mt-8 text-sm text-muted-foreground">No organization is linked to your account.</p> : <>
      {isNew && <FirstEventGuide onCreate={newEvent}/>}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5 [&>:last-child:nth-child(odd)]:col-span-2 lg:[&>:last-child:nth-child(odd)]:col-span-1">
        {money && trendQ.data && <StatTile icon={CurrencyInr} tint="violet" value={`₹${trendTotals(trendQ.data.points).collected.toLocaleString("en-IN")}`} label="Fees, last 90 days"/>}
        <StatTile icon={UsersThree} tint="rose" value={d.registered.toLocaleString("en-IN")} label="Registered"/>
        <StatTile icon={Ticket} tint="blue" value={d.checkedIn.toLocaleString("en-IN")} label="Attended"/>
        <StatTile icon={Certificate} tint="orange" value={d.certificates.toLocaleString("en-IN")} label="Certificates"/>
        {canWallet ? <StatTile icon={Wallet} tint="teal" value={d.walletCredits.toLocaleString("en-IN")} label="Wallet credits"/> : <StatTile icon={CalendarDots} tint="teal" value={d.totalEvents.toLocaleString("en-IN")} label="Events"/>}
      </div>
      {!isNew && <div className="mt-6">{trendQ.data ? <TrendPanel points={trendQ.data.points} money={money}/> : trendQ.isError ? <p role="alert" className="rounded-2xl border bg-card p-6 text-sm text-destructive">The activity chart could not be loaded.</p> : <div aria-label="Loading activity" className="h-[26rem] animate-pulse rounded-2xl border bg-card"/>}</div>}
      {canWallet && <div className="mt-6"><QuotaBanner org={{ id: d.id, name: d.name }} q={d.quota} canManage={canWallet} /></div>}
      {!isNew && <div className="mt-5">
        <section className="rounded-2xl border bg-card p-5">
          {top ? <>
            <div className="flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${top.status === "live" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{STATUS[top.status]}</span><span className="text-xs text-muted-foreground">Your main event</span></div>
            <h2 className="mt-2 font-display text-xl font-semibold sm:text-2xl">{top.title}</h2>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><CalendarDots weight="duotone" className="size-4" />{top.startDate ? eventDateRange(top.startDate, top.endDate) : "Date not set"}</span>{top.venue && <span className="inline-flex items-center gap-1"><MapPin weight="duotone" className="size-4" />{top.venue}</span>}<span className="inline-flex items-center gap-1"><UsersThree weight="duotone" className="size-4" />{top.registered.toLocaleString()} registered</span></p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {!volunteer && <Button asChild><Link to="/admin/hub/$eventId" params={{ eventId: top.id }}><Gauge weight="duotone" />Open event</Link></Button>}
              <Button asChild variant="outline"><Link to="/admin/scan" search={{ eventId: top.id }}><Scan />Gate scanner</Link></Button>
              <Button asChild variant="outline"><Link to="/admin/roster" search={{ eventId: top.id }}><UsersThree weight="duotone" />Attendee list</Link></Button>
            </div>
          </> : <div className="py-6 text-center"><CalendarDots weight="duotone" className="mx-auto size-8 text-primary" /><h2 className="mt-3 font-display text-xl font-semibold">Create your first event</h2><p className="mt-1 text-sm text-muted-foreground">Set up registration, gate check-in and certificates in a few steps.</p>{!volunteer && <Button className="mt-4" onClick={() => void navigate({ to: "/admin/events", search: { eventId: "new" } })}><Plus />New event</Button>}</div>}
        </section>
      </div>}
      {others.length > 0 && <section className="mt-4 rounded-2xl border bg-card"><div className="flex items-center justify-between border-b px-5 py-3"><h2 className="text-sm font-semibold">Other events</h2>{!volunteer && <Link to="/admin/my-events" className="text-xs font-medium text-primary">See all</Link>}</div>
        <ul className="divide-y">{others.map((e) => <li key={e.id}><Link to={volunteer ? "/admin/scan" : "/admin/hub/$eventId"} params={{ eventId: e.id } as never} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/50"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{e.title}</p><p className="text-xs text-muted-foreground">{STATUS[e.status]} · {e.registered} registered</p></div><CaretRight className="size-4 shrink-0 text-muted-foreground" /></Link></li>)}</ul></section>}
    </>}
  </main>;
}
