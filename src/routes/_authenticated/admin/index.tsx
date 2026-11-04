import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { TIER_LABEL, UpgradeDialog } from "@/components/OrgDialogs";
import { PlatformCockpit } from "@/components/PlatformCockpit";
import { QuotaBanner } from "@/components/QuotaBanner";
import { BadgeCheck, CalendarDays, Plus, QrCode, UsersRound, WalletCards } from "lucide-react";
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
  const canWallet = roles.some((r) => r === "platform_admin" || r === "org_admin");
  // SuperAdmin with no specific organization chosen always sees the whole platform, never the alphabetically first org.
  const isPlatform = roles.includes("platform_admin") && (!orgId || orgId === PLATFORM_SCOPE);
  const enabled = !isPlatform;
  const q = useQuery({ queryKey: ["org-overview", orgId], queryFn: () => getOrgOverview({ data: { organizationId: orgId } }), enabled });
  const d = q.data?.org;
  if (isPlatform) return <main className="p-4 pb-24 md:p-8">
    <div><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">All organizations</h1>
      <p className="mt-2 text-sm text-muted-foreground">Whole platform summary across every organization.</p></div>
    <PlatformCockpit />
  </main>;
  return <main className="p-4 pb-24 md:p-8">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div><p className="text-sm font-semibold uppercase text-primary">Organization</p><h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">{d?.name ?? "Overview"}</h1>{d && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"><BadgeCheck className="size-3.5" />{TIER_LABEL[d.tier] ?? d.tier} plan</span>{canWallet && d.tier !== "enterprise" && d.tier !== "institutional_pro" && <Button size="sm" variant="secondary" onClick={() => setUpgrade(true)}>Upgrade plan</Button>}</div>}
        <p className="mt-2 text-sm text-muted-foreground">All your events and totals at a glance.</p>{upgrade && d && <UpgradeDialog org={{ id: d.id, name: d.name, tier: d.tier }} onClose={() => setUpgrade(false)} />}</div>
      <div className="flex flex-wrap gap-2">
                {d && !canCreateEvent(d.tier, d.recent.length) ? <Button asChild variant="outline"><Link to="/pricing">Upgrade for next event</Link></Button> : <Button asChild><Link to="/admin/events" search={{ eventId: "new" }}><Plus />New event</Link></Button>}
      </div>
    </div>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Overview could not be loaded.</p> : !d ? <p className="mt-8 text-sm text-muted-foreground">No organization is linked to your account.</p> : <>
      <div className="mt-6"><QuotaBanner org={{ id: d.id, name: d.name }} q={d.quota} canManage={canWallet} /></div>
      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="col-span-2 rounded-md border bg-card p-4 md:col-span-4"><div className="flex items-center gap-2"><CalendarDays className="size-4 text-primary" /><p className="text-sm font-semibold">Events</p></div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-5">{[["Total", d.totalEvents], ["Live", d.live], ["Upcoming", d.upcoming], ["Completed", d.completed], ["Draft", d.draft]].map(([l, v]) => <div key={l as string} className="rounded-md bg-muted/60 py-2"><p className="text-2xl font-semibold">{(v as number).toLocaleString()}</p><p className="text-xs text-muted-foreground">{l}</p></div>)}</div></div>
        {[{ l: "Registered", v: d.registered, I: UsersRound }, { l: "Attended", v: d.checkedIn, I: QrCode }, { l: "Certificates", v: d.certificates, I: BadgeCheck }, { l: "Wallet credits", v: d.walletCredits, I: WalletCards }].map(({ l, v, I }) => <div key={l} className="rounded-md border bg-card p-4"><I className="size-4 text-primary" /><p className="mt-2 text-2xl font-semibold">{v.toLocaleString()}</p><p className="text-xs text-muted-foreground">{l}</p></div>)}
      </section>
      {canWallet && <p className="mt-2 text-right text-xs"><Link to="/admin/wallet" className="text-primary underline-offset-2 hover:underline">Open wallet →</Link></p>}
    </>}
  </main>;
}
