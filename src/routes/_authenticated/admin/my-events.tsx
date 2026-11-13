import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, Building2, CalendarDays, MapPin, Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { usePlatformDirectory } from "@/components/PlatformDirectory";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { canCreateEvent } from "@/lib/event-limits";
import { UpgradeDialog } from "@/components/OrgDialogs";

export const Route = createFileRoute("/_authenticated/admin/my-events")({
  head: () => ({ meta: [{ title: "My events | CerGeMA" }, { name: "description", content: "All events of your organization in one list." }, { property: "og:title", content: "My events | CerGeMA" }, { property: "og:description", content: "Pick an event to open its hub." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: MyEvents,
});

const statusStyle = { live: "bg-primary/15 text-primary", upcoming: "bg-muted text-foreground", completed: "bg-muted text-muted-foreground", draft: "border border-dashed bg-accent text-accent-foreground" } as const;
const statusLabel = { live: "Live", upcoming: "Upcoming", completed: "Completed", draft: "Draft" } as const;
type Filter = "all" | keyof typeof statusLabel;

function MyEvents() {
  const [orgId] = useActiveOrgId();
  const { roles } = useStaffAccess();
  if (roles.includes("platform_admin") && (!orgId || orgId === PLATFORM_SCOPE)) return <AllPlatformEvents />;
  return <OrgEvents orgId={orgId} />;
}

function AllPlatformEvents() {
  const q = usePlatformDirectory();
  const [org, setOrg] = useState("all");
  const [filter, setFilter] = useState<Filter>("all");
  const all = q.data?.events ?? [];
  const byOrg = org === "all" ? all : all.filter((e) => e.organizationId === org);
  const shown = filter === "all" ? byOrg : byOrg.filter((e) => e.status === filter);
  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <p className="text-sm font-semibold uppercase text-primary">SuperAdmin</p><h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">All platform events</h1>
    <p className="mt-2 text-sm text-muted-foreground">Every event from every organization. Pick an organization to narrow the list.</p>
    <div className="mt-5 flex flex-wrap gap-2">
      <select value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Organization" className="h-9 rounded-md border bg-card px-3 text-sm">
        <option value="all">All organizations ({all.length})</option>
        {(q.data?.orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.name} ({o.eventCount})</option>)}
      </select>
      {(["all", "live", "upcoming", "completed", "draft"] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)}
        className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground"}`}>
        {f === "all" ? "All" : statusLabel[f]} ({f === "all" ? byOrg.length : byOrg.filter((e) => e.status === f).length})</button>)}
    </div>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
      : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Events could not be loaded.</p>
      : shown.length === 0 ? <p className="mt-6 rounded-md border bg-card p-6 text-center text-sm text-muted-foreground">No events in this group.</p>
      : <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shown.map((e) =>
        <Link key={e.id} to="/admin/hub/$eventId" params={{ eventId: e.id }} className="group flex flex-col rounded-md border bg-card p-4 transition hover:border-primary">
          <p className="flex items-center gap-1.5 text-xs font-medium text-chart-3"><Building2 className="size-3.5" />{e.organizationName}</p>
          <div className="mt-1 flex items-start justify-between gap-2"><p className="font-semibold leading-snug">{e.title}</p><span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${statusStyle[e.status]}`}>{statusLabel[e.status]}</span></div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" />{new Date(e.startDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}</p>
          <div className="mt-3 flex items-center justify-between"><span className="flex items-center gap-1.5 text-sm"><UsersRound className="size-4 text-primary" />{e.registered.toLocaleString()} registered</span>
            <span className="flex items-center gap-1 text-sm font-medium text-primary">Open hub <ArrowRight className="size-4" /></span></div>
        </Link>)}</div>}
  </main>;
}

function OrgEvents({ orgId }: { orgId: string | null }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [upgrade, setUpgrade] = useState(false);
  const { roles } = useStaffAccess();
  const q = useQuery({ queryKey: ["org-overview", orgId], queryFn: () => getOrgOverview({ data: { organizationId: orgId } }) });
  const events = q.data?.org?.recent ?? [];
  const limitReached = !!q.data?.org && !canCreateEvent(q.data.org.tier, events.length, q.data.org.passes);
  const shown = filter === "all" ? events : events.filter((e) => e.status === filter);
  const count = (f: Filter) => (f === "all" ? events.length : events.filter((e) => e.status === f).length);

  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold uppercase text-primary">Events</p><h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">My events</h1>
        <p className="mt-2 text-sm text-muted-foreground">{q.data?.org ? <><span className="font-medium text-foreground">{q.data.org.name}</span> · </> : null}Tap an event to open its hub. To work on another organization, go to My account.</p></div>
      {limitReached
        ? (roles.some((r) => r === "volunteer") && !roles.some((r) => r === "org_admin" || r === "event_manager" || r === "platform_admin")
          ? null : <Button variant="outline" onClick={() => setUpgrade(true)}>Upgrade for next event</Button>)
        : <Button asChild><Link to="/admin/events" search={{ eventId: "new" }}><Plus />New event</Link></Button>}
    </div>
    {limitReached && <p className="mt-4 rounded-md border bg-accent p-3 text-sm text-accent-foreground">1 of 1 free pilot event used. For your next event, choose a Pay-per-Event pass or Institutional Pro.</p>}
    <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
      {(["all", "live", "upcoming", "completed", "draft"] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)}
        className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground"}`}>
        {f === "all" ? "All" : statusLabel[f]} ({count(f)})</button>)}
    </div>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
      : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Events could not be loaded.</p>
      : shown.length === 0 ? <div className="mt-6 rounded-md border bg-card p-6 text-center"><p className="text-sm text-muted-foreground">{events.length === 0 ? "No events yet." : "No events in this group."}</p>
          {events.length === 0 && <Button asChild className="mt-3"><Link to="/admin/events" search={{ eventId: "new" }}><Plus />Create your first event</Link></Button>}</div>
      : <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shown.map((e) =>
        <Link key={e.id} to="/admin/hub/$eventId" params={{ eventId: e.id }} className="group flex flex-col rounded-md border bg-card p-4 transition hover:border-primary">
          <div className="flex items-start justify-between gap-2"><p className="font-semibold leading-snug">{e.title}</p><span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${statusStyle[e.status]}`}>{statusLabel[e.status]}</span></div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" />{new Date(e.startDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}</p>
          {e.venue && <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5" />{e.venue}</p>}
          <div className="mt-3 flex items-center justify-between"><span className="flex items-center gap-1.5 text-sm"><UsersRound className="size-4 text-primary" />{e.registered.toLocaleString()} registered</span>
            <span className="flex items-center gap-1 text-sm font-medium text-primary">Open hub <ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></span></div>
        </Link>)}</div>}
    {upgrade && q.data?.org && <UpgradeDialog org={{ id: q.data.org.id, name: q.data.org.name, tier: q.data.org.tier }} onClose={() => setUpgrade(false)} />}
  </main>;
}
