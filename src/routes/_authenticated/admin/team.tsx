import { UpgradeDialog } from "@/components/OrgDialogs";
import { PageTitle } from "@/components/PageTitle";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Building2, Copy, Lock, LoaderCircle, Mail, MessageCircle, Phone, Send, Trash2, UserPlus, UsersRound } from "@/components/icons";
import { RowsSkeleton } from "@/components/PageEnter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLATFORM_SCOPE, setActiveOrgId, useActiveOrgId } from "@/hooks/use-active-org";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { getTeam, inviteTeamMember, removeTeamMember, revokeTeamInvite } from "@/lib/team.functions";
import { INVITE_ROLE_LABEL, INVITE_ROLES, type InviteRole } from "@/lib/team-rules";

export const Route = createFileRoute("/_authenticated/admin/team")({
  head: () => ({ meta: [
    { title: "Team & coordinators | Utsara" },
    { name: "description", content: "Invite coordinators and volunteers to help run your events." },
    { property: "og:title", content: "Team & coordinators | Utsara" },
    { property: "og:description", content: "Invite coordinators and volunteers to help run your events." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: TeamPage,
});

const ROLE_NAME: Record<string, string> = { platform_admin: "SuperAdmin", ...INVITE_ROLE_LABEL, org_admin: "Organization Admin" };

function TeamPage() {
  const [activeOrg] = useActiveOrgId();
  const orgId = activeOrg && activeOrg !== PLATFORM_SCOPE ? activeOrg : null;
  const qc = useQueryClient();
  const fetchTeam = useServerFn(getTeam); const invite = useServerFn(inviteTeamMember); const revoke = useServerFn(revokeTeamInvite); const remove = useServerFn(removeTeamMember);
  const q = useQuery({ queryKey: ["team", orgId], queryFn: () => fetchTeam({ data: { orgId: orgId! } }), enabled: Boolean(orgId) });
  const [email, setEmail] = useState(""); const [role, setRole] = useState<InviteRole>("event_manager");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [upgrade, setUpgrade] = useState(false);
  const [sent, setSent] = useState<{ link: string; emailed: boolean; text: string } | null>(null);

  if (!orgId) return <OrgPicker />;

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(""); setSent(null);
    try {
      const r = await invite({ data: { orgId: orgId!, email, role } });
      if (!r.ok) { setMsg(r.message); return; }
      setSent({ link: r.link, emailed: r.emailed, text: `Namaste! You are invited to join ${r.orgName} on Utsara as ${r.roleLabel}. Please open this link to accept: ${r.link}` });
      setEmail(""); void qc.invalidateQueries({ queryKey: ["team", orgId] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Could not send the invitation."); } finally { setBusy(false); }
  }
  async function act(fn: () => Promise<unknown>) { setBusy(true); try { await fn(); await qc.invalidateQueries({ queryKey: ["team", orgId] }); } finally { setBusy(false); } }

  const d = q.data;
  return <main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    {upgrade && d && <UpgradeDialog org={d.org} prefer="institutional_pro" onClose={() => setUpgrade(false)} />}
    <PageTitle eyebrow={d?.org.name ?? "Organization"}>Team & coordinators</PageTitle>
    <p className="mt-2 text-muted-foreground">Co-admins have the same rights as the owner (plan, team, bank and payouts). Coordinators run events, certificates and papers, and can buy an Event Pass. Volunteers only scan entry passes.</p>

    {q.isLoading ? <RowsSkeleton className="mt-8"/> : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">{q.error instanceof Error ? q.error.message : "The team could not be loaded."}</p> : d && <>
      {!d.canManage ? <p className="mt-6 rounded-2xl border bg-card p-4 text-sm text-muted-foreground">Need a recharge, a plan change or bank details updated? Contact your Organization Admin below.</p> : d.canInvite ? <form onSubmit={send} className="mt-6 grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-[1fr_220px_auto] md:items-end">
        <div><Label htmlFor="inv-email">Email of the person</Label><Input id="inv-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="professor@college.edu" className="mt-1.5 h-11" /></div>
        <div><Label>Role</Label><Select value={role} onValueChange={(v) => setRole(v as InviteRole)}><SelectTrigger className="mt-1.5 h-11"><SelectValue /></SelectTrigger><SelectContent>{INVITE_ROLES.map((r) => <SelectItem key={r} value={r}>{INVITE_ROLE_LABEL[r]}</SelectItem>)}</SelectContent></Select></div>
        <Button className="h-11" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : <UserPlus />}Send invitation</Button>
      </form> : <div className="mt-6 rounded-2xl border border-dashed bg-card p-5"><p className="flex items-center gap-2 font-semibold"><Lock className="size-4 text-primary" />Team invitations are part of Institutional Pro</p><p className="mt-1 text-sm text-muted-foreground">Upgrade to invite coordinators and volunteers to help run your events.</p><Button size="sm" className="mt-3" onClick={() => setUpgrade(true)}>Upgrade plan</Button></div>}

      {msg && <p role="alert" className="mt-3 rounded-2xl bg-muted p-3 text-sm">{msg}</p>}
      {sent && <div role="status" className="mt-4 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm">
        <p className="font-semibold"><Send className="mr-1 inline size-4" />{sent.emailed ? "Invitation emailed." : "Invitation ready — email could not be sent, please share the link."}</p>
        <p className="mt-1 text-muted-foreground">You can also send it on WhatsApp so they see it quickly.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(sent.link).then(() => setMsg("Link copied."))}><Copy />Copy link</Button>
          <Button size="sm" variant="outline" asChild><a href={`https://wa.me/?text=${encodeURIComponent(sent.text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Send on WhatsApp</a></Button>
        </div>
      </div>}

      <section className="mt-8"><h2 className="flex items-center gap-2 font-display text-xl font-semibold"><UsersRound className="size-5 text-primary" />Team members</h2>
        <div className="mt-3 divide-y rounded-2xl border bg-card">{d.members.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No one yet.</p> : d.members.map((m) => { const wa = m.mobile ? m.mobile.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1") : null; return <div key={m.id} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="truncate font-medium">{m.name ?? m.email}{m.isMe && <span className="text-muted-foreground"> (you)</span>}</p><p className="text-sm"><span className="font-medium text-primary">{ROLE_NAME[m.role] ?? m.role}</span>{m.name && <span className="text-muted-foreground"> · {m.email}</span>}{m.mobile && <span className="text-muted-foreground"> · {m.mobile}</span>}</p></div>
          {!m.isMe && <div className="flex items-center gap-1">
            {m.mobile && <Button size="icon" variant="outline" asChild><a href={`tel:${m.mobile}`} aria-label={`Call ${m.email}`}><Phone /></a></Button>}
            {wa && <Button size="icon" variant="outline" asChild><a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${m.email}`}><MessageCircle /></a></Button>}
            <Button size="icon" variant="outline" asChild><a href={`mailto:${m.email}`} aria-label={`Email ${m.email}`}><Mail /></a></Button>
            {d.canManage && (INVITE_ROLES as readonly string[]).includes(m.role) && <Button size="icon" variant="ghost" aria-label={`Remove ${m.email}`} disabled={busy} onClick={() => { if (confirm(`Remove ${m.email} from the team?`)) void act(() => remove({ data: { orgId: orgId!, roleId: m.id } })); }}><Trash2 /></Button>}
          </div>}</div>; })}</div>
      </section>

      {d.invites.length > 0 && <section className="mt-8"><h2 className="font-display text-xl font-semibold">Waiting to accept</h2>
        <div className="mt-3 divide-y rounded-2xl border bg-card">{d.invites.map((i) => <div key={i.id} className="flex items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="truncate font-medium">{i.email}</p><p className="text-sm text-muted-foreground">{ROLE_NAME[i.role] ?? i.role} · {i.state === "expired" ? "Link expired — invite again" : "Invitation sent"}</p></div><Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => revoke({ data: { orgId: orgId!, inviteId: i.id } }))}>Cancel</Button></div>)}</div>
      </section>}
    </>}
  </main>;
}

function OrgPicker() {
  const q = useQuery({ queryKey: ["org-overview", null], queryFn: () => getOrgOverview({ data: { organizationId: null } }) });
  const orgs = q.data?.orgs ?? [];
  return <main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <PageTitle>Team & coordinators</PageTitle>
    <p className="mt-2 text-muted-foreground">Select an organization to view its coordinators and team.</p>
    {q.isLoading ? <RowsSkeleton/> : orgs.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">No organizations found.</p>
      : <div className="mt-5 divide-y rounded-2xl border bg-card">{orgs.map((o) => <button key={o.id} type="button" onClick={() => setActiveOrgId(o.id)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-muted">
        <Building2 className="size-4 text-chart-3" /><span className="mr-auto font-medium">{o.name}</span><span className="text-xs text-muted-foreground">{TIER_LABEL[o.tier] ?? o.tier}</span></button>)}</div>}
  </main>;
}
