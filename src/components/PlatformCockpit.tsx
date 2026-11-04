import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Building2, CalendarDays, FileBadge, IndianRupee, LoaderCircle, Settings, ShieldCheck, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPlatformOverview } from "@/lib/platform-admin.functions";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { PlatformDirectory } from "@/components/PlatformDirectory";

const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const ACTION: Record<string, string> = { platform_settings_updated: "Platform settings changed", organization_plan_updated: "Plan changed", wallet_adjusted: "Wallet adjusted", organization_created: "Organization created", organization_verified_changed: "Verification changed" };

export function PlatformCockpit() {
  const fetchIt = useServerFn(getPlatformOverview);
  const q = useQuery({ queryKey: ["platform-overview"], queryFn: () => fetchIt() });
  if (q.isLoading) return <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading platform summary…</p>;
  if (q.isError || !q.data) return <p role="alert" className="mt-6 text-sm text-destructive">Platform summary could not be loaded.</p>;
  const d = q.data;
  const kpis = [
    { l: "Organizations", v: d.orgCount, i: Building2 }, { l: "Events", v: d.eventCount, s: `${d.liveEvents} live now`, i: CalendarDays },
    { l: "Participants", v: d.participants, i: Users }, { l: "Certificates this month", v: d.certsMonth, s: `${d.certsAll.toLocaleString("en-IN")} total`, i: FileBadge },
    { l: "Recharges this month", v: `₹${d.revenueInr.toLocaleString("en-IN")}`, i: IndianRupee }, { l: "Waiting verification", v: d.unverified, i: ShieldCheck },
  ];
  return <><section className="mt-6 rounded-md border border-primary/30 bg-card p-5 sm:p-6">
    <div className="flex flex-wrap items-center gap-2"><div className="mr-auto"><p className="text-sm font-semibold uppercase text-primary">Platform control</p>
      <h2 className="font-display text-xl font-semibold">Whole platform at a glance</h2></div>
      <Button asChild size="sm"><Link to="/admin/organizations"><Building2 />Organizations</Link></Button>
      <Button asChild size="sm" variant="outline"><Link to="/admin/settings"><Settings />Prices & limits</Link></Button>
      <Button asChild size="sm" variant="outline"><Link to="/admin/wallet"><Wallet />Wallets</Link></Button>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{kpis.map((k) => <div key={k.l} className="rounded-md border p-3">
      <p className="flex items-center gap-1 text-xs text-muted-foreground"><k.i className="size-3.5" />{k.l}</p>
      <p className="mt-1 text-xl font-semibold">{typeof k.v === "number" ? k.v.toLocaleString("en-IN") : k.v}</p>{k.s && <p className="text-xs text-muted-foreground">{k.s}</p>}</div>)}</div>
    <div className="mt-3 flex flex-wrap gap-2">{Object.entries(d.tiers).map(([t, n]) => <span key={t} className="rounded-md bg-muted px-2 py-1 text-xs">{TIER_LABEL[t] ?? t}: <b>{n}</b></span>)}</div>
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <Box title="Needs attention">
        {d.lowBalance.length === 0 && d.leads.length === 0 ? <p className="text-sm text-muted-foreground">All clear.</p> : <>
          {d.lowBalance.map((o) => <li key={o.id} className="flex items-center gap-2 text-sm"><AlertTriangle className="size-3.5 text-destructive" /><span className="mr-auto">{o.name}</span><span className="text-xs text-muted-foreground">{o.balance} credits left</span></li>)}
          {d.leads.map((l) => <li key={l.id} className="flex items-center gap-2 text-sm"><Building2 className="size-3.5 text-primary" /><span className="mr-auto">Enterprise enquiry: {l.institution_name}</span><span className="text-xs text-muted-foreground">{fmt(l.created_at)}</span></li>)}
        </>}
      </Box>
      <Box title="Newest organizations">{d.recentOrgs.map((o) => <li key={o.id} className="flex items-center gap-2 text-sm"><span className="mr-auto">{o.name}</span><span className="text-xs text-muted-foreground">{TIER_LABEL[o.tier] ?? o.tier} · {fmt(o.createdAt)}</span></li>)}</Box>
      <Box title="Recent admin actions" wide>{d.audit.length === 0 ? <p className="text-sm text-muted-foreground">No actions yet.</p> : d.audit.map((a) => <li key={a.id} className="flex items-center gap-2 text-sm"><span className="mr-auto">{ACTION[a.action] ?? a.action.replace(/_/g, " ")}</span><span className="text-xs text-muted-foreground">{fmt(a.created_at)}</span></li>)}</Box>
    </div>
  </section><PlatformDirectory /></>;
}

function Box({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={`rounded-md border p-4 ${wide ? "md:col-span-2" : ""}`}><h3 className="text-sm font-semibold">{title}</h3><ul className="mt-2 space-y-2">{children}</ul></div>;
}
