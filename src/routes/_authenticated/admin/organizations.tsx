import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { adjustWalletCredits, getOrganizationsAdmin, updateOrganizationPlan } from "@/lib/platform-admin.functions";

export const Route = createFileRoute("/_authenticated/admin/organizations")({
  head: () => ({ meta: [{ title: "Organizations | CerGeMA" }, { name: "description", content: "Manage organization plans, special deals and wallet credits." }, { property: "og:title", content: "CerGeMA Organizations" }, { property: "og:description", content: "Manage organization plans and credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: OrganizationsPage,
});

const TIERS = [["free_community", "Free Community"], ["pay_per_event", "Pay per Event"], ["institutional_pro", "Institutional Pro"], ["enterprise", "Enterprise"]] as const;
type Tier = (typeof TIERS)[number][0];
type Org = { id: string; name: string; tier: Tier; wallet_balance_credits: number; custom_certificate_quota: number | null; custom_rate_per_credit: number | null; usedThisMonth: number };

function OrganizationsPage() {
  const { roles } = useStaffAccess(); const ok = roles.includes("platform_admin");
  const load = useServerFn(getOrganizationsAdmin);
  const q = useQuery({ queryKey: ["admin-orgs"], queryFn: () => load(), enabled: ok });
  if (!ok) return <main className="p-4 md:p-8"><h1 className="font-display text-3xl font-semibold">Platform administrator required</h1></main>;
  return <main className="max-w-5xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-4xl font-semibold">Organizations</h1>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p className="mt-8 text-sm text-destructive">Organizations could not be loaded.</p> :
      <div className="mt-6 space-y-4">{(q.data as Org[]).map((o) => <OrgCard key={o.id} org={o} />)}</div>}</main>;
}

function OrgCard({ org }: { org: Org }) {
  const savePlan = useServerFn(updateOrganizationPlan); const adjust = useServerFn(adjustWalletCredits); const qc = useQueryClient();
  const [tier, setTier] = useState<Tier>(org.tier); const [quota, setQuota] = useState(org.custom_certificate_quota?.toString() ?? ""); const [rate, setRate] = useState(org.custom_rate_per_credit?.toString() ?? "");
  const [credits, setCredits] = useState(""); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function plan() { setBusy(true); setMsg(""); try { await savePlan({ data: { organizationId: org.id, tier, customQuota: quota === "" ? null : Number(quota), customRate: rate === "" ? null : Number(rate) } }); setMsg("Plan saved."); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } catch { setMsg("Plan could not be saved. Check the values."); } finally { setBusy(false); } }
  async function credit() { setBusy(true); setMsg(""); try { const r = await adjust({ data: { organizationId: org.id, credits: Number(credits), reason } }); if (r.ok) { setMsg(`Balance is now ${r.balance}.`); setCredits(""); setReason(""); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } else setMsg(r.message); } catch { setMsg("Enter a non-zero amount and a reason."); } finally { setBusy(false); } }
  return <section className="rounded-md border bg-card p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">{org.name}</h2><p className="text-sm text-muted-foreground"><strong className="text-foreground">{org.wallet_balance_credits.toLocaleString()}</strong> credits · {org.usedThisMonth.toLocaleString()} certificates this month</p></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr_auto] sm:items-end"><label className="text-xs">Plan<select value={tier} onChange={(e) => setTier(e.target.value as Tier)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">{TIERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-xs">Special monthly limit<Input type="number" min={0} value={quota} onChange={(e) => setQuota(e.target.value)} placeholder="Plan default" className="mt-1" /></label>
      <label className="text-xs">Special ₹ per credit<Input type="number" step="0.05" min={0.1} value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Platform rate" className="mt-1" /></label>
      <Button disabled={busy} onClick={() => void plan()}>Save plan</Button></div>
    <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"><label className="text-xs">Add / remove credits<Input type="number" value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="e.g. 100 or -50" className="mt-1" /></label>
      <label className="text-xs">Reason<Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Goodwill, correction…" className="mt-1" /></label>
      <Button variant="outline" disabled={busy || !credits || reason.trim().length < 3} onClick={() => void credit()}>{busy && <LoaderCircle className="animate-spin" />}Apply</Button></div>
    {msg && <p role="status" className="mt-3 text-sm text-muted-foreground">{msg}</p>}</section>;
}
