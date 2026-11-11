import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FileText, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { getOrgOverview, getOrgReport } from "@/lib/staff-data.functions";
import { openPack, periodPackHtml } from "@/lib/evidence-pack";
import { decimalHours } from "@/lib/attendance-status";

export const Route = createFileRoute("/_authenticated/admin/reports")({
  head: () => ({ meta: [{ title: "Reports | CerGeMA" }, { name: "description", content: "Participation across your institution and its branches, and year-wise evidence packs." }, { property: "og:title", content: "CerGeMA Reports" }, { property: "og:description", content: "Cross-branch participation and evidence packs." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ReportsPage,
});

/** Indian academic year containing today: 1 April to 31 March. */
function academicYear(now = new Date()) {
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: `${y}-04-01`, to: `${y + 1}-03-31` };
}

function ReportsPage() {
  const [active] = useActiveOrgId();
  const orgsQ = useQuery({ queryKey: ["org-overview", null], queryFn: () => getOrgOverview({ data: { organizationId: null } }) });
  const orgs = orgsQ.data?.orgs ?? [];
  const org = active === PLATFORM_SCOPE ? undefined : (orgs.find((o) => o.id === active) ?? orgs[0]);
  const [range, setRange] = useState(academicYear);
  const q = useQuery({ queryKey: ["org-report", org?.id, range.from, range.to], queryFn: () => getOrgReport({ data: { organizationId: org!.id, ...range } }), enabled: Boolean(org) && range.from <= range.to });
  const [blocked, setBlocked] = useState(false);
  const d = q.data;

  const byBranch = useMemo(() => {
    const m = new Map<string, { name: string; events: number; registered: number; attended: number; certificates: number; minutes: number; withHours: number }>();
    for (const b of d?.branches ?? []) m.set(b.id, { name: b.name, events: 0, registered: 0, attended: 0, certificates: 0, minutes: 0, withHours: 0 });
    for (const e of d?.events ?? []) { const b = m.get(e.branchId); if (!b) continue; b.events += 1; b.registered += e.registered; b.attended += e.attended; b.certificates += e.certificates; b.minutes += e.totalMinutes; b.withHours += e.withHours; }
    return [...m.values()];
  }, [d]);
  const byMonth = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of d?.events ?? []) { const k = e.startDate.slice(0, 7); m.set(k, (m.get(k) ?? 0) + e.attended); }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [d]);
  const maxMonth = Math.max(1, ...byMonth.map(([, v]) => v));
  const multi = (d?.branches.length ?? 0) > 1;

  return <main className="max-w-5xl p-4 pb-24 md:p-8">
    <p className="text-sm font-semibold uppercase text-primary">Reports</p>
    <h1 className="mt-1 font-display text-4xl font-semibold">{org?.name ?? "Reports"}</h1>
    {active === PLATFORM_SCOPE ? <p className="mt-6 text-sm text-muted-foreground">Choose an organization in the header to see its report.</p>
    : orgsQ.isLoading ? <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
    : !org ? <p className="mt-6 text-sm text-muted-foreground">You are not part of an organization yet.</p> : <>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-xs">From<Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="mt-1" /></label>
        <label className="text-xs">To<Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="mt-1" /></label>
        <Button variant="outline" onClick={() => setRange(academicYear())}>This academic year</Button>
        <Button disabled={!d?.events.length} onClick={() => { if (d && !openPack(periodPackHtml(d.organization, range, d.events))) setBlocked(true); }}><FileText />Open activity report</Button>
      </div>
      {blocked && <p role="alert" className="mt-2 text-xs text-destructive">Your browser blocked the new tab. Allow pop-ups for this site and try again.</p>}
      {q.isLoading ? <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading report…</p>
      : q.isError || !d ? <p role="alert" className="mt-8 text-sm text-destructive">{q.error instanceof Error ? q.error.message : "The report could not be loaded."}</p> : <div className="mt-6 space-y-6">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Events" value={d.events.length} />
          <Stat label="Attended" value={d.events.reduce((s, e) => s + e.attended, 0)} />
          <Stat label="Certificates" value={d.events.reduce((s, e) => s + e.certificates, 0)} />
          <Stat label="Verified hours" value={decimalHours(d.events.reduce((s, e) => s + e.totalMinutes, 0))} />
        </div>
        {multi && <section className="rounded-md border bg-card p-4"><h2 className="mb-2 text-sm font-semibold">By branch</h2>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="py-2">Branch</th><th>Events</th><th>Registered</th><th>Attended</th><th>Turnout</th><th>Certificates</th><th className="text-right">Hours</th></tr></thead>
            <tbody className="divide-y">{byBranch.map((b) => <tr key={b.name}><td className="py-2 font-medium">{b.name}</td><td>{b.events}</td><td>{b.registered}</td><td>{b.attended}</td><td>{b.registered ? `${Math.round((b.attended / b.registered) * 100)}%` : "—"}</td><td>{b.certificates}</td><td className="text-right">{b.withHours ? decimalHours(b.minutes) : "—"}</td></tr>)}</tbody></table></div></section>}
        {!multi && !d.organization.isBranch && <p className="text-xs text-muted-foreground">Running several campuses or branches? Ask CerGeMA support to link them to this organization and they will appear here side by side.</p>}
        {byMonth.length > 0 && <section className="rounded-md border bg-card p-4"><h2 className="mb-2 text-sm font-semibold">Attendance by month</h2>
          <div className="flex h-40 items-end gap-1">{byMonth.map(([k, v]) => <div key={k} className="flex flex-1 flex-col items-center gap-1" title={`${k}: ${v}`}><span className="text-[10px]">{v}</span><div className="w-full rounded-t bg-primary" style={{ height: `${(v / maxMonth) * 110}px` }} /><span className="text-[9px] text-muted-foreground">{new Date(`${k}-01`).toLocaleDateString("en-IN", { month: "short" })}</span></div>)}</div></section>}
        <section className="rounded-md border bg-card p-4"><h2 className="mb-2 text-sm font-semibold">Events</h2>
          {d.events.length === 0 ? <p className="text-sm text-muted-foreground">No events in this period.</p> :
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="py-2">Date</th><th>Event</th>{multi && <th>Branch</th>}<th>Attended</th><th>Certificates</th><th className="text-right">Hours</th></tr></thead>
            <tbody className="divide-y">{d.events.map((e) => <tr key={e.id}><td className="py-2 whitespace-nowrap">{new Date(e.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td><td>{e.branchId === org.id || orgs.some((o) => o.id === e.branchId) ? <Link to="/admin/hub/$eventId" params={{ eventId: e.id }} className="text-primary hover:underline">{e.title}</Link> : e.title}</td>{multi && <td>{e.branchName}</td>}<td>{e.attended} / {e.registered}</td><td>{e.certificates}</td><td className="text-right">{e.withHours ? decimalHours(e.totalMinutes) : "—"}</td></tr>)}</tbody></table></div>}
        </section>
      </div>}
    </>}
  </main>;
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-md border bg-card px-2.5 py-2"><p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-base font-semibold tabular-nums md:text-xl">{value.toLocaleString("en-IN")}</p></div>;
}
