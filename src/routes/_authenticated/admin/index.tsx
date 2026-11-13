import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { TIER_LABEL, UpgradeDialog } from "@/components/OrgDialogs";
import { PlatformCockpit } from "@/components/PlatformCockpit";
import { QuotaBanner } from "@/components/QuotaBanner";
import { BadgeCheck, CalendarDays, ChevronRight, LayoutDashboard, LayoutGrid, MapPin, Plus, QrCode, UsersRound, WalletCards, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { canCreateEvent } from "@/lib/event-limits";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Organization overview | CerGeMA" }, { name: "description", content: "All events, attendance, certificates and credits of your organization." }, { property: "og:title", content: "CerGeMA Organization Overview" }, { property: "og:description", content: "All events and totals of your organization at a glance." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});


function Dashboard() {
  const [orgId] = useActiveOrgId(); const [upgrade, setUpgrade] = useState(false);
  const { roles } = useStaffAccess();
  const navigate = useNavigate();
  const volunteer = roles.length > 0 && roles.every((r) => r === "volunteer");
  const canWallet = roles.some((r) => r === "platform_admin" || r === "org_admin");
  // SuperAdmin with no specific organization chosen always sees the whole platform, never the alphabetically first org.
  const isPlatform = roles.includes("platform_admin") && (!orgId || orgId === PLATFORM_SCOPE);
  const enabled = !isPlatform;
  const q = useQuery({ queryKey: ["org-overview", orgId], queryFn: () => getOrgOverview({ data: { organizationId: orgId } }), enabled });
  const d = q.data?.org;
  if (isPlatform) return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <PlatformCockpit />
  </main>;
  const canNew = d ? canCreateEvent(d.tier, d.recent.length, d.passes) : true;
  const top = d?.recent.find((e) => e.status !== "completed") ?? d?.recent[0];
  const others = d?.recent.filter((e) => e.id !== top?.id).slice(0, 4) ?? [];
  const STATUS: Record<string, string> = { live: "Live", upcoming: "Upcoming", draft: "Draft", completed: "Completed" };
  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:items-end sm:justify-between">
      <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Organization</p>
        <h1 className="mt-1 truncate font-display text-2xl font-semibold sm:text-3xl lg:text-4xl">{d?.name ?? "Overview"}</h1>
        {d && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"><BadgeCheck className="size-3.5" />{TIER_LABEL[d.tier] ?? d.tier} plan</span>
          {canWallet && d.tier !== "enterprise" && d.tier !== "institutional_pro" && <Button size="sm" variant="outline" className="h-7" onClick={() => setUpgrade(true)}><Zap />Upgrade</Button>}</div>}
      </div>
      {!volunteer && <Button className="shrink-0" onClick={() => canNew ? void navigate({ to: "/admin/events", search: { eventId: "new" } }) : setUpgrade(true)}><Plus /><span className="hidden sm:inline">New event</span><span className="sm:hidden">New</span></Button>}
    </header>
    {upgrade && d && <UpgradeDialog org={{ id: d.id, name: d.name, tier: d.tier }} onClose={() => setUpgrade(false)} />}
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Overview could not be loaded.</p> : !d ? <p className="mt-8 text-sm text-muted-foreground">No organization is linked to your account.</p> : <>
      {canWallet && <div className="mt-5"><QuotaBanner org={{ id: d.id, name: d.name }} q={d.quota} canManage={canWallet} /></div>}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <section className="rounded-lg border bg-card p-5 shadow-sm lg:col-span-2">
          {top ? <>
            <div className="flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${top.status === "live" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{STATUS[top.status]}</span><span className="text-xs text-muted-foreground">Your main event</span></div>
            <h2 className="mt-2 font-display text-xl font-semibold sm:text-2xl">{top.title}</h2>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><CalendarDays className="size-4" />{top.startDate ? new Date(top.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Date not set"}</span>{top.venue && <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{top.venue}</span>}<span className="inline-flex items-center gap-1"><UsersRound className="size-4" />{top.registered.toLocaleString()} registered</span></p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {!volunteer && <Button asChild><Link to="/admin/hub/$eventId" params={{ eventId: top.id }}><LayoutDashboard />Open event</Link></Button>}
              <Button asChild variant="outline"><Link to="/admin/scan" search={{ eventId: top.id }}><QrCode />Gate scanner</Link></Button>
              <Button asChild variant="outline"><Link to="/admin/roster" search={{ eventId: top.id }}><UsersRound />Attendee list</Link></Button>
            </div>
          </> : <div className="py-6 text-center"><CalendarDays className="mx-auto size-8 text-primary" /><h2 className="mt-3 font-display text-xl font-semibold">Create your first event</h2><p className="mt-1 text-sm text-muted-foreground">Set up registration, gate check-in and certificates in a few steps.</p>{!volunteer && <Button className="mt-4" onClick={() => canNew ? void navigate({ to: "/admin/events", search: { eventId: "new" } }) : setUpgrade(true)}><Plus />New event</Button>}</div>}
        </section>
        <section className="rounded-lg border bg-card p-5 shadow-sm">
          <h2 className="text-sm font-semibold">Quick actions</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-1">
            {[!volunteer && { to: "/admin/my-events", l: "All events", I: LayoutGrid }, canWallet && { to: "/admin/team", l: "Team", I: UsersRound }, canWallet && { to: "/admin/wallet", l: "Wallet", I: WalletCards }, { to: "/admin/scan", l: "Gate scan", I: QrCode }].filter(Boolean).map((x) => { const { to, l, I } = x as { to: string; l: string; I: typeof QrCode }; return <Link key={to} to={to as never} className="flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium hover:border-primary hover:bg-primary/5"><I className="size-4 shrink-0 text-primary" /><span className="truncate">{l}</span><ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" /></Link>; })}
          </div>
        </section>
      </div>
      <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[{ l: "Registered", v: d.registered, I: UsersRound }, { l: "Attended", v: d.checkedIn, I: QrCode }, { l: "Certificates", v: d.certificates, I: BadgeCheck }, ...(canWallet ? [{ l: "Wallet credits", v: d.walletCredits, I: WalletCards }] : [{ l: "Events", v: d.totalEvents, I: CalendarDays }])].map(({ l, v, I }) => <div key={l} className="rounded-lg border bg-card p-4"><I className="size-4 text-primary" /><p className="mt-2 text-2xl font-semibold">{v.toLocaleString()}</p><p className="text-xs text-muted-foreground">{l}</p></div>)}
      </section>
      {others.length > 0 && <section className="mt-4 rounded-lg border bg-card shadow-sm"><div className="flex items-center justify-between border-b px-5 py-3"><h2 className="text-sm font-semibold">Other events</h2>{!volunteer && <Link to="/admin/my-events" className="text-xs font-medium text-primary">See all</Link>}</div>
        <ul className="divide-y">{others.map((e) => <li key={e.id}><Link to={volunteer ? "/admin/scan" : "/admin/hub/$eventId"} params={{ eventId: e.id } as never} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/50"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{e.title}</p><p className="text-xs text-muted-foreground">{STATUS[e.status]} · {e.registered} registered</p></div><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></Link></li>)}</ul></section>}
    </>}
  </main>;
}
