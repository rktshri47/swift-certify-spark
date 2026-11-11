import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { BadgeCheck, LoaderCircle, Plus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { adjustWalletCredits, createOrganization, getOrganizationsAdmin, setOrganizationParent, setOrganizationVerified, updateOrganizationPlan } from "@/lib/platform-admin.functions";
import { effectiveQuota, type TierDefaults } from "@/lib/quota";
import { listEnterpriseEnquiries } from "@/lib/enterprise.functions";

export const Route = createFileRoute("/_authenticated/admin/organizations")({
  head: () => ({ meta: [{ title: "Organizations | CerGeMA" }, { name: "description", content: "Manage organization plans, special deals and wallet credits." }, { property: "og:title", content: "CerGeMA Organizations" }, { property: "og:description", content: "Manage organization plans and credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: OrganizationsPage,
});

const TIERS = [["free_community", "Free Community"], ["pay_per_event", "Pay per Event"], ["institutional_pro", "Institutional Pro"], ["enterprise", "Enterprise"]] as const;
type Tier = (typeof TIERS)[number][0];
type Org = { id: string; name: string; slug: string; primary_email: string; is_verified: boolean; tier: Tier; wallet_balance_credits: number; custom_certificate_quota: number | null; custom_rate_per_credit: number | null; parent_organization_id: string | null; usedThisMonth: number };
type Ctx = { defaults: TierDefaults; rate: number; orgs: Org[] };
const PRESETS = [1000, 5000, 25000, 50000, 100000];

function OrganizationsPage() {
  const { roles } = useStaffAccess(); const ok = roles.includes("platform_admin");
  const load = useServerFn(getOrganizationsAdmin);
  const q = useQuery({ queryKey: ["admin-orgs"], queryFn: () => load(), enabled: ok });
  if (!ok) return <main className="p-4 md:p-8"><h1 className="font-display text-3xl font-semibold">Platform administrator required</h1></main>;
  return <main className="max-w-5xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-4xl font-semibold">Organizations</h1>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError || !q.data ? <p className="mt-8 text-sm text-destructive">Organizations could not be loaded.</p> :
      <><Enquiries /><NewOrg /><div className="mt-6 space-y-4">{(q.data.orgs as Org[]).map((o) => <OrgCard key={o.id} org={o} ctx={{ ...q.data, orgs: q.data.orgs as Org[] }} />)}</div></>}</main>;
}

function Enquiries() {
  const load = useServerFn(listEnterpriseEnquiries);
  const q = useQuery({ queryKey: ["enterprise-enquiries"], queryFn: () => load() });
  if (!q.data?.length) return null;
  return <section className="mt-6 rounded-md border bg-card"><h2 className="border-b p-4 font-semibold">Enterprise enquiries ({q.data.length})</h2>
    <ul className="divide-y">{q.data.map((e) => <li key={e.id} className="p-4 text-sm"><p className="font-medium">{e.institution_name}{e.city ? ` · ${e.city}` : ""}</p>
      <p className="text-muted-foreground">{e.contact_name} · {e.email} · {e.mobile}</p>
      <p className="text-xs text-muted-foreground">{e.branches ? `${e.branches} branches · ` : ""}{e.yearly_certificates ? `${e.yearly_certificates.toLocaleString("en-IN")} certificates/year · ` : ""}{new Date(e.created_at).toLocaleString()}</p>
      {e.message && <p className="mt-1">{e.message}</p>}</li>)}</ul></section>;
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

function OrgCard({ org, ctx }: { org: Org; ctx: Ctx }) {
  const savePlan = useServerFn(updateOrganizationPlan); const adjust = useServerFn(adjustWalletCredits); const verify = useServerFn(setOrganizationVerified); const qc = useQueryClient();
  const [tier, setTier] = useState<Tier>(org.tier); const [quota, setQuota] = useState(org.custom_certificate_quota?.toString() ?? ""); const [rate, setRate] = useState(org.custom_rate_per_credit?.toString() ?? "");
  const [note, setNote] = useState("");
  const [credits, setCredits] = useState(""); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function plan() { setBusy(true); setMsg(""); try { await savePlan({ data: { organizationId: org.id, tier, customQuota: quota === "" ? null : Number(quota), customRate: rate === "" ? null : Number(rate), reason: note || undefined } }); setMsg("Plan saved."); setNote(""); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } catch { setMsg("Plan could not be saved. Check the values."); } finally { setBusy(false); } }
  async function credit() { setBusy(true); setMsg(""); try { const r = await adjust({ data: { organizationId: org.id, credits: Number(credits), reason } }); if (r.ok) { setMsg(`Balance is now ${r.balance}.`); setCredits(""); setReason(""); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); } else setMsg(r.message); } catch { setMsg("Enter a non-zero amount and a reason."); } finally { setBusy(false); } }
  const limit = effectiveQuota(org.tier, org.custom_certificate_quota, ctx.defaults);
  const pct = limit > 0 ? Math.min(100, (org.usedThisMonth / limit) * 100) : 100;
  const preview = effectiveQuota(tier, quota === "" ? null : Number(quota), ctx.defaults);
  return <section className="rounded-md border bg-card p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><div><h2 className="flex items-center gap-1.5 text-lg font-semibold">{org.name}{org.is_verified && <BadgeCheck className="size-4 text-primary" aria-label="Verified" />}</h2><p className="text-xs text-muted-foreground">{org.primary_email}</p><label className="mt-2 flex items-center gap-2 text-xs"><Switch checked={org.is_verified} onCheckedChange={(v) => void verify({ data: { organizationId: org.id, verified: v } }).then(() => qc.invalidateQueries({ queryKey: ["admin-orgs"] }))} />Verified</label><HqPicker org={org} orgs={ctx.orgs} /></div><p className="text-sm text-muted-foreground"><strong className="text-foreground">{org.wallet_balance_credits.toLocaleString()}</strong> credits</p></div>
    <div className="mt-4 rounded-md bg-muted/50 p-3"><div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span><strong>{org.usedThisMonth.toLocaleString("en-IN")}</strong> / {limit.toLocaleString("en-IN")} free certificates this month</span>
      <span className="flex gap-1.5"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${org.custom_certificate_quota != null ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`}>{org.custom_certificate_quota != null ? "Special limit" : "Plan default"}</span>
        {org.custom_rate_per_credit != null && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">₹{org.custom_rate_per_credit} / credit</span>}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div className={`h-full ${pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-accent" : "bg-primary"}`} style={{ width: `${pct}%` }} /></div>
      <p className="mt-1 text-xs text-muted-foreground">{Math.max(0, limit - org.usedThisMonth).toLocaleString("en-IN")} left · after that, each certificate uses 1 wallet credit</p></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr] sm:items-end"><label className="text-xs">Plan<select value={tier} onChange={(e) => setTier(e.target.value as Tier)} className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm">{TIERS.map(([v, l]) => <option key={v} value={v}>{l} ({ctx.defaults[v].toLocaleString("en-IN")}/mo)</option>)}</select></label>
      <label className="text-xs">Special monthly limit<Input type="number" min={0} value={quota} onChange={(e) => setQuota(e.target.value)} placeholder={`Plan default (${ctx.defaults[tier].toLocaleString("en-IN")})`} className="mt-1" /></label>
      <label className="text-xs">Special ₹ per credit<Input type="number" step="0.05" min={0.1} value={rate} onChange={(e) => setRate(e.target.value)} placeholder={`Platform rate (₹${ctx.rate})`} className="mt-1" /></label></div>
    <div className="mt-2 flex flex-wrap gap-1.5"><Button size="sm" variant={quota === "" ? "secondary" : "outline"} onClick={() => setQuota("")}>Plan default</Button>{PRESETS.map((n) => <Button key={n} size="sm" variant={quota === String(n) ? "secondary" : "outline"} onClick={() => setQuota(String(n))}>{n.toLocaleString("en-IN")}</Button>)}</div>
    <div className="mt-3 grid gap-3 sm:grid-cols-[2fr_auto] sm:items-end"><label className="text-xs">Note / agreement reference (optional)<Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. University MOU 2026-27" className="mt-1" /></label>
      <Button disabled={busy} onClick={() => void plan()}>Save plan · {preview.toLocaleString("en-IN")}/mo</Button></div>
    <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"><label className="text-xs">Add / remove credits<Input type="number" value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="e.g. 100 or -50" className="mt-1" /></label>
      <label className="text-xs">Reason<Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Goodwill, correction…" className="mt-1" /></label>
      <Button variant="outline" disabled={busy || !credits || reason.trim().length < 3} onClick={() => void credit()}>{busy && <LoaderCircle className="animate-spin" />}Apply</Button></div>
    {msg && <p role="status" className="mt-3 text-sm text-muted-foreground">{msg}</p>}</section>;
}

/** Link a branch to its HQ so the HQ sees cross-branch reports. One level only: an HQ cannot be a branch. */
function HqPicker({ org, orgs }: { org: Org; orgs: Org[] }) {
  const save = useServerFn(setOrganizationParent); const qc = useQueryClient(); const [msg, setMsg] = useState("");
  const hasBranches = orgs.some((o) => o.parent_organization_id === org.id);
  if (hasBranches) return <p className="mt-2 text-xs font-medium text-primary">HQ · {orgs.filter((o) => o.parent_organization_id === org.id).length} branch(es)</p>;
  const choices = orgs.filter((o) => o.id !== org.id && !o.parent_organization_id);
  async function change(parentId: string) { setMsg(""); const r = await save({ data: { organizationId: org.id, parentId: parentId || null } }).catch(() => ({ ok: false as const, message: "Could not link the organization." })); if (!r.ok) setMsg(r.message); await qc.invalidateQueries({ queryKey: ["admin-orgs"] }); }
  return <label className="mt-2 block text-xs">Branch of<select value={org.parent_organization_id ?? ""} onChange={(e) => void change(e.target.value)} className="ml-2 h-8 rounded-md border bg-background px-2 text-xs"><option value="">— independent —</option>{choices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>{msg && <span role="alert" className="ml-2 text-destructive">{msg}</span>}</label>;
}
