import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { BadgeCheck, LoaderCircle, Plus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { adjustWalletCredits, createOrganization, getOrganizationsAdmin, setOrganizationVerified, updateOrganizationPlan } from "@/lib/platform-admin.functions";

export const Route = createFileRoute("/_authenticated/admin/organizations")({
  head: () => ({ meta: [{ title: "Organizations | CerGeMA" }, { name: "description", content: "Manage organization plans, special deals and wallet credits." }, { property: "og:title", content: "CerGeMA Organizations" }, { property: "og:description", content: "Manage organization plans and credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: OrganizationsPage,
});

const TIERS = [["free_community", "Free Community"], ["pay_per_event", "Pay per Event"], ["institutional_pro", "Institutional Pro"], ["enterprise", "Enterprise"]] as const;
type Tier = (typeof TIERS)[number][0];
type Org = { id: string; name: string; slug: string; primary_email: string; is_verified: boolean; tier: Tier; wallet_balance_credits: number; custom_certificate_quota: number | null; custom_rate_per_credit: number | null; usedThisMonth: number };

function OrganizationsPage() {
  const { roles } = useStaffAccess(); const ok = roles.includes("platform_admin");
  const load = useServerFn(getOrganizationsAdmin);
  const q = useQuery({ queryKey: ["admin-orgs"], queryFn: () => load(), enabled: ok });
  if (!ok) return <main className="p-4 md:p-8"><h1 className="font-display text-3xl font-semibold">Platform administrator required</h1></main>;
  return <main className="max-w-5xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-4xl font-semibold">Organizations</h1>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p className="mt-8 text-sm text-destructive">Organizations could not be loaded.</p> :
      <><NewOrg /><div className="mt-6 space-y-4">{(q.data as Org[]).map((o) => <OrgCard key={o.id} org={o} />)}</div></>}</main>;
}

function NewOrg() {
  const create = useServerFn(createOrganization); const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [slug, setSlug] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setMsg("");
    try { const r = await create({ data: { name: String(f.get("name")), slug, email: String(f.get("email")), mobile: String(f.get("mobile")).replace(/[\s()-]/g, ""), tier: String(f.get("tier")) as Tier } });
      if (r.ok) { setMsg("Organization created."); setOpen(false); setSlug(""); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } else setMsg(r.message); }
    catch { setMsg("Check the details. Mobile must look like +919876543210."); } finally { setBusy(false); } }
  if (!open) return <div className="mt-6"><Button onClick={() => setOpen(true)}><Plus />Add organization</Button>{msg && <p role="status" className="mt-2 text-sm text-muted-foreground">{msg}</p>}</div>;
  return <form onSubmit={submit} className="mt-6 grid gap-3 rounded-md border bg-card p-5 sm:grid-cols-2"><h2 className="font-semibold sm:col-span-2">New organization</h2>
    <label className="text-xs">Name<Input name="name" required minLength={2} className="mt-1" onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60))} /></label>
    <label className="text-xs">Web address<Input value={slug} onChange={(e) => setSlug(e.target.value)} required className="mt-1" /></label>
    <label className="text-xs">Contact email<Input name="email" type="email" required className="mt-1" /></label>
    <label className="text-xs">Contact mobile<Input name="mobile" type="tel" required placeholder="+91…" className="mt-1" /></label>
    <label className="text-xs">Plan<select name="tier" defaultValue="free_community" className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">{TIERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <div className="flex items-end gap-2"><Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Create</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    {msg && <p role="status" className="text-sm text-destructive sm:col-span-2">{msg}</p>}</form>;
}

function OrgCard({ org }: { org: Org }) {
  const savePlan = useServerFn(updateOrganizationPlan); const adjust = useServerFn(adjustWalletCredits); const verify = useServerFn(setOrganizationVerified); const qc = useQueryClient();
  const [tier, setTier] = useState<Tier>(org.tier); const [quota, setQuota] = useState(org.custom_certificate_quota?.toString() ?? ""); const [rate, setRate] = useState(org.custom_rate_per_credit?.toString() ?? "");
  const [credits, setCredits] = useState(""); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function plan() { setBusy(true); setMsg(""); try { await savePlan({ data: { organizationId: org.id, tier, customQuota: quota === "" ? null : Number(quota), customRate: rate === "" ? null : Number(rate) } }); setMsg("Plan saved."); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } catch { setMsg("Plan could not be saved. Check the values."); } finally { setBusy(false); } }
  async function credit() { setBusy(true); setMsg(""); try { const r = await adjust({ data: { organizationId: org.id, credits: Number(credits), reason } }); if (r.ok) { setMsg(`Balance is now ${r.balance}.`); setCredits(""); setReason(""); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } else setMsg(r.message); } catch { setMsg("Enter a non-zero amount and a reason."); } finally { setBusy(false); } }
  return <section className="rounded-md border bg-card p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><div><h2 className="flex items-center gap-1.5 text-lg font-semibold">{org.name}{org.is_verified && <BadgeCheck className="size-4 text-primary" aria-label="Verified" />}</h2><p className="text-xs text-muted-foreground">{org.primary_email}</p><label className="mt-2 flex items-center gap-2 text-xs"><Switch checked={org.is_verified} onCheckedChange={(v) => void verify({ data: { organizationId: org.id, verified: v } }).then(() => qc.invalidateQueries({ queryKey: ["admin-orgs"] }))} />Verified</label></div><p className="text-sm text-muted-foreground"><strong className="text-foreground">{org.wallet_balance_credits.toLocaleString()}</strong> credits · {org.usedThisMonth.toLocaleString()} certificates this month</p></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr_auto] sm:items-end"><label className="text-xs">Plan<select value={tier} onChange={(e) => setTier(e.target.value as Tier)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">{TIERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-xs">Special monthly limit<Input type="number" min={0} value={quota} onChange={(e) => setQuota(e.target.value)} placeholder="Plan default" className="mt-1" /></label>
      <label className="text-xs">Special ₹ per credit<Input type="number" step="0.05" min={0.1} value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Platform rate" className="mt-1" /></label>
      <Button disabled={busy} onClick={() => void plan()}>Save plan</Button></div>
    <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"><label className="text-xs">Add / remove credits<Input type="number" value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="e.g. 100 or -50" className="mt-1" /></label>
      <label className="text-xs">Reason<Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Goodwill, correction…" className="mt-1" /></label>
      <Button variant="outline" disabled={busy || !credits || reason.trim().length < 3} onClick={() => void credit()}>{busy && <LoaderCircle className="animate-spin" />}Apply</Button></div>
    {msg && <p role="status" className="mt-3 text-sm text-muted-foreground">{msg}</p>}</section>;
}
