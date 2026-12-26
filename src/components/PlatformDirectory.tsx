import { eventDateRange } from "@/lib/event-dates";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowRight, Building2, ChevronDown, LoaderCircle, Search } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPlatformDirectory } from "@/lib/platform-admin.functions";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { setActiveOrgId } from "@/hooks/use-active-org";
import { EditOrgButton } from "@/components/EditOrgButton";

export const STATUS_LABEL = { live: "Live", upcoming: "Upcoming", completed: "Completed", draft: "Draft" } as const;
export const STATUS_STYLE = { live: "bg-primary/15 text-primary", upcoming: "bg-muted text-foreground", completed: "bg-muted text-muted-foreground", draft: "border border-dashed bg-accent text-accent-foreground" } as const;

export function usePlatformDirectory(enabled = true) {
  const fetchIt = useServerFn(getPlatformDirectory);
  return useQuery({ queryKey: ["platform-directory"], queryFn: () => fetchIt(), enabled });
}

/** All organizations on the platform with plan, wallet and their events. */
export function PlatformDirectory() {
  const q = usePlatformDirectory();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  if (q.isLoading) return <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading organizations…</p>;
  if (q.isError || !q.data) return <p role="alert" className="mt-6 text-sm text-destructive">Organizations could not be loaded.</p>;
  const s = search.trim().toLowerCase();
  const list = q.data.orgs.filter((o) => !s || o.name.toLowerCase().includes(s) || (o.email ?? "").toLowerCase().includes(s));
  return <section className="mt-6 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-center gap-3"><div className="mr-auto"><h2 className="font-display text-xl font-semibold">Organizations directory</h2>
      <p className="text-xs text-muted-foreground">{q.data.orgs.length} organizations · {q.data.events.length} events · tap a row to see its events</p></div>
      <div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="pl-9" aria-label="Search organizations" /></div>
    </div>
    <div className="mt-4 space-y-3">{list.length === 0 ? <p className="text-sm text-muted-foreground">No organization matches.</p> : list.map((o) => <div key={o.id} className="overflow-hidden rounded-2xl border-2 border-chart-3/40">
      <div className="flex flex-wrap items-center gap-2 bg-chart-3/15 p-3">
        <button type="button" onClick={() => setOpen(open === o.id ? null : o.id)} className="mr-auto flex min-w-0 items-center gap-3 text-left" aria-expanded={open === o.id}>
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-chart-3 text-primary-foreground"><Building2 className="size-4" /></span>
          <span className="min-w-0"><span className="block font-semibold">{o.name}</span>
            <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground"><span className="rounded-full bg-card px-2 font-medium text-foreground">{TIER_LABEL[o.tier] ?? o.tier}</span><span>{o.eventCount} events{o.liveCount ? ` · ${o.liveCount} live` : ""}</span><span>{o.certificates} certificates</span><span>{o.wallet} credits</span>{o.email && <span>{o.email}</span>}</span></span>
          <ChevronDown className={`size-4 shrink-0 transition ${open === o.id ? "rotate-180" : ""}`} />
        </button>
        <EditOrgButton organizationId={o.id} />
        <Button asChild size="sm" variant="outline"><Link to="/admin/my-events" onClick={() => setActiveOrgId(o.id)}>Manage</Link></Button>
      </div>
      {open === o.id && <div className="divide-y bg-card">{o.events.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No events yet.</p> : o.events.map((e) => <div key={e.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
        <span className="mr-auto min-w-0"><span className="font-medium">{e.title}</span><span className="block text-xs text-muted-foreground">{eventDateRange(e.startDate, e.endDate)} · {e.registered} registered · {e.certificates} certificates</span></span>
        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[e.status]}`}>{STATUS_LABEL[e.status]}</span>
        <Button asChild size="sm" variant="ghost"><Link to="/admin/hub/$eventId" params={{ eventId: e.id }} onClick={() => setActiveOrgId(o.id)}>Open hub<ArrowRight /></Link></Button>
      </div>)}</div>}
    </div>)}</div>
  </section>;
}
