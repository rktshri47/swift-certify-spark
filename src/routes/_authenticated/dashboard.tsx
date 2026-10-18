import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CalendarDays, Clock3, Download, LoaderCircle, LogOut, MapPin, Pencil, Plus, QrCode, ShieldCheck, Users, X } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { correctMyName, getMyAccount, setMyPaperTitle, openMyCertificate, type IssuedCertificate, type MyRegistration } from "@/lib/certificate.functions";
import type { CertificateTemplate } from "@/lib/certificate-template";
import { useSignOut } from "@/hooks/use-session";
import { createMyWorkspace, getMyHostedWorkspaces } from "@/lib/onboarding.functions";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { confirmDemoPlanPayment, startPlanCheckout } from "@/lib/plan.functions";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AccountPhoto } from "@/components/AccountPhoto";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "My account — CerGeMA" },
    { name: "description", content: "Your CerGeMA role, upcoming events, entry passes and certificates in one place." },
    { property: "og:title", content: "My account — CerGeMA" },
    { property: "og:description", content: "Your upcoming events, entry passes and certificates." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

const ROLE_LABEL: Record<string, string> = { platform_admin: "Platform admin", org_admin: "Organization admin", event_manager: "Event manager", volunteer: "Volunteer" };
const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Dashboard() {
  const fetchAccount = useServerFn(getMyAccount);
  const open = useServerFn(openMyCertificate);
  const signOut = useSignOut();
  const q = useQuery({ queryKey: ["my-account"], queryFn: () => fetchAccount() });
  const [pass, setPass] = useState<MyRegistration | null>(null);
  const [fix, setFix] = useState<MyRegistration | null>(null);
  const [cert, setCert] = useState<{ c: IssuedCertificate; t: CertificateTemplate | null } | null>(null);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState("");

  async function openCert(id: string) {
    setBusy(id); setMsg("");
    try { const r = await open({ data: { participantId: id } }); if (r.ok) setCert({ c: r.certificate, t: r.template ?? null }); else setMsg(r.message); }
    catch { setMsg("Something went wrong. Please try again."); } finally { setBusy(""); }
  }

  const data = q.data;
  const regs = data?.registrations ?? [];
  const upcoming = regs.filter((r) => !r.isCompleted);
  const past = regs.filter((r) => r.isCompleted);
  const isStaff = (data?.roles.length ?? 0) > 0;
  const ownsWorkspace = data?.roles.some((r) => r.role === "org_admin" || r.role === "platform_admin") ?? false;
  const [startWs, setStartWs] = useState(false);

  return <div className="min-h-screen pb-24"><PublicHeader /><main className="mx-auto max-w-4xl px-4 py-8 md:py-12">
    <section className="rounded-md border bg-card p-5 sm:p-7">
      <p className="text-sm font-semibold uppercase text-primary">My CerGeMA</p>
      <h1 className="mt-1 break-all font-display text-2xl font-semibold sm:text-3xl">{data?.email ?? "Your account"}</h1>
      <div className="mt-4"><AccountPhoto /></div>
      <div className="mt-4 flex flex-wrap gap-2">
        {isStaff ? data!.roles.map((r, i) => <span key={i} className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><ShieldCheck className="size-3.5" />{ROLE_LABEL[r.role] ?? r.role}{r.organization ? ` · ${r.organization}` : ""}</span>)
          : <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-medium"><BadgeCheck className="size-3.5" />Participant</span>}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {[{ l: "Upcoming", v: upcoming.length }, { l: "Attended", v: regs.filter((r) => r.checkedIn).length }, { l: "Certificates", v: regs.filter((r) => r.issued).length }].map((s) => <div key={s.l} className="rounded-md border p-3"><p className="text-2xl font-semibold">{s.v}</p><p className="text-xs text-muted-foreground">{s.l}</p></div>)}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {isStaff && <Button asChild><Link to="/admin"><Building2 />Open staff workspace</Link></Button>}
        <Button variant="outline" onClick={() => void signOut()}><LogOut />Sign out</Button>
      </div>
    </section>

    {data && !ownsWorkspace && !cert && <HostCard onStart={() => setStartWs(true)} />}
    {data && isStaff && !cert && <HostedEvents />}

    {msg && <p role="alert" className="mt-4 rounded-md bg-muted p-3 text-sm">{msg}</p>}

    {cert ? <section className="mt-6 space-y-4 rounded-md border bg-card p-5">
      <Button variant="ghost" size="sm" onClick={() => setCert(null)}><ArrowLeft />Back</Button>
      <h2 className="text-xl font-semibold">{cert.c.eventTitle}</h2>
      <CertificateRenderer participant={cert.c} template={cert.t} />
      <Link to="/verify/$certificateId" params={{ certificateId: cert.c.certificateId }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Public verification page <ArrowRight className="size-4" /></Link>
    </section> : q.isLoading ? <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading your events…</p>
    : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Your account details could not be loaded.</p> : <>
      <Section title="My participation — upcoming" empty="You have no upcoming registrations." items={upcoming} render={(r) => <>
        <Button size="sm" onClick={() => setPass(r)}><QrCode />Entry pass</Button>
        {r.allowPapers && !r.issued && (r.role === "participant" || r.role === "presenter") && <PaperTitle reg={r} onSaved={(n) => { setMsg(n); void q.refetch(); }} />}
        <Button asChild size="sm" variant="ghost"><Link to="/events/$slug" params={{ slug: r.eventSlug }}>Details</Link></Button>
      </>} />
      <Section title="My certificates" empty="Certificates appear here after events you attended end." items={past} render={(r) => r.checkedIn && r.feePending !== null && !r.issued
        ? <span className="flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"><Clock3 className="size-3" />Fee pending{r.feePending ? `: ₹${r.feePending}` : ""} — contact the organizer</span>
        : r.checkedIn
        ? <>{r.correctionUntil && <Button size="sm" variant="outline" onClick={() => setFix(r)}><Pencil />Fix name ({hoursLeft(r.correctionUntil)}h left)</Button>}
          <Button size="sm" disabled={!!busy} onClick={() => { if (r.correctionUntil && !window.confirm(`Your certificate will show "${r.name}". After you open it, the name is locked permanently. Continue?`)) return; void openCert(r.participantId); }}>{busy === r.participantId ? <LoaderCircle className="animate-spin" /> : <Download />}{r.issued ? "Open certificate" : "Get certificate"}</Button></>
        : <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"><Clock3 className="size-3" />Not checked in</span>} />
    </>}
  </main>
  {startWs && <WorkspaceDialog onClose={() => setStartWs(false)} />}
  {pass && <PassDialog reg={pass} onClose={() => setPass(null)} />}
  {fix && <FixNameDialog reg={fix} onClose={() => setFix(null)} onSaved={() => { setFix(null); setMsg("Your name was corrected."); void q.refetch(); }} />}
  <MobileBar /></div>;
}

function PaperTitle({ reg, onSaved }: { reg: MyRegistration; onSaved: (note: string) => void }) {
  const save = useServerFn(setMyPaperTitle);
  const [open, setOpen] = useState(false); const [title, setTitle] = useState(reg.roleDetail ?? ""); const [busy, setBusy] = useState(false);
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Pencil />{reg.roleDetail ? "Paper title" : "Presenting a paper? (optional)"}</Button>;
  return <form className="flex w-full flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { const r = await save({ data: { participantId: reg.participantId, title } }); onSaved(r.ok ? (title.trim() ? "Paper title saved. It will appear on your certificate." : "Paper title removed.") : r.message); if (r.ok) setOpen(false); } finally { setBusy(false); } }}>
    <Input className="h-9 min-w-0 flex-1" maxLength={200} placeholder="Title of your paper or poster" value={title} onChange={(e) => setTitle(e.target.value)} />
    <Button size="sm" type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Save</Button>
  </form>;
}

const hoursLeft = (iso: string) => Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 3600000));

function FixNameDialog({ reg, onClose, onSaved }: { reg: MyRegistration; onClose: () => void; onSaved: () => void }) {
  const save = useServerFn(correctMyName);
  const [en, setEn] = useState(reg.name); const [local, setLocal] = useState(reg.nameLocal ?? "");
  const [err, setErr] = useState(""); const [saving, setSaving] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setErr("");
    try { const r = await save({ data: { participantId: reg.participantId, nameEnglish: en, nameLocal: local } }); if (r.ok) onSaved(); else setErr(r.message); }
    catch { setErr("Please enter a valid name and try again."); } finally { setSaving(false); }
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-label="Fix name spelling">
    <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-md border bg-card p-5 shadow-lg">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Fix name spelling</h2>
        <p className="text-sm text-muted-foreground">{reg.eventTitle} · open for {hoursLeft(reg.correctionUntil!)} more hours, until you open the certificate.</p></div>
        <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label="Close"><X /></Button></div>
      <label className="block text-sm font-medium">Name in English<Input className="mt-1" value={en} onChange={(e) => setEn(e.target.value)} required minLength={2} maxLength={120} /></label>
      <label className="block text-sm font-medium">Name in your language (optional)<Input className="mt-1" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={120} /></label>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={saving}>{saving && <LoaderCircle className="animate-spin" />}Save name</Button></div>
    </form></div>;
}

function Section({ title, empty, items, render }: { title: string; empty: string; items: MyRegistration[]; render: (r: MyRegistration) => React.ReactNode }) {
  return <section className="mt-8"><h2 className="font-display text-xl font-semibold">{title}</h2>
    {items.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{empty}</p> :
      <ul className="mt-3 divide-y rounded-md border bg-card">{items.map((r) => <li key={r.participantId} className="flex flex-wrap items-center gap-3 p-4">
        <div className="mr-auto min-w-0"><p className="font-semibold">{r.eventTitle}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><Building2 className="size-3.5" />{r.organizationName}</span><span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{fmt(r.startDate)}</span>{r.venue && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{r.venue}</span>}</p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">{r.registrationId} · {r.name}</p></div>
        <div className="flex gap-2">{render(r)}</div></li>)}</ul>}
  </section>;
}

function PassDialog({ reg, onClose }: { reg: MyRegistration; onClose: () => void }) {
  const [src, setSrc] = useState("");
  useEffect(() => { void import("qrcode").then((m) => m.default.toDataURL(reg.registrationId, { margin: 1, width: 480 })).then(setSrc); }, [reg.registrationId]);
  return <div role="dialog" aria-modal="true" aria-label="Entry pass" className="fixed inset-0 z-[60] grid place-items-center bg-background/80 p-4 backdrop-blur" onClick={onClose}>
    <div className="w-full max-w-sm rounded-md border bg-card p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-end"><Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}><X /></Button></div>
      <p className="text-sm font-semibold uppercase text-primary">Entry pass</p>
      <h3 className="mt-1 font-display text-xl font-semibold">{reg.eventTitle}</h3>
      <p className="text-sm text-muted-foreground">{reg.name}</p>
      <div className="mx-auto mt-5 aspect-square w-64 rounded-md bg-card p-2">{src ? <img src={src} alt="Entry QR code" className="size-full" /> : <LoaderCircle className="mx-auto mt-24 animate-spin" />}</div>
      <p className="mt-4 font-mono text-lg font-semibold tracking-widest">{reg.registrationId}</p>
      <p className="mt-1 text-xs text-muted-foreground">Show this at the gate to check in.</p>
      <Button asChild className="mt-4 w-full"><Link to="/pass/$registrationId" params={{ registrationId: reg.registrationId }}>Open full pass (print / save)</Link></Button>
    </div></div>;
}

const TIER_LABEL: Record<string, string> = { free_community: "Free", pay_per_event: "Pay per event", institutional_pro: "Institution Pro", enterprise: "Enterprise" };

function UpgradeDialog({ org, onClose }: { org: { id: string; name: string; tier: string }; onClose: () => void }) {
  const limitsFn = useServerFn(getPublicPlanLimits); const start = useServerFn(startPlanCheckout); const confirm = useServerFn(confirmDemoPlanPayment);
  const qc = useQueryClient();
  const lq = useQuery({ queryKey: ["public-plan-limits"], queryFn: () => limitsFn() });
  const [plan, setPlan] = useState<"pay_per_event" | "institutional_pro">(org.tier === "pay_per_event" ? "institutional_pro" : "pay_per_event");
  const [order, setOrder] = useState<{ orderId: string; amountInr: number } | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [done, setDone] = useState(false);
  const l = lq.data;
  const options = [
    { id: "pay_per_event" as const, name: "Pay per event", price: l?.pricePayPerEvent, per: "per event", limit: l?.payPerEvent },
    { id: "institutional_pro" as const, name: "Institution Pro", price: l?.pricePro, per: "per year", limit: l?.pro },
  ].filter((o) => o.id !== org.tier);
  async function go() { setBusy(true); setMsg(""); try { setOrder(await start({ data: { organizationId: org.id, plan } })); } catch (e) { setMsg(e instanceof Error ? e.message : "Could not start payment."); } finally { setBusy(false); } }
  async function pay() { if (!order) return; setBusy(true); try { await confirm({ data: { organizationId: org.id, plan, orderId: order.orderId } }); setDone(true); await qc.invalidateQueries({ queryKey: ["my-hosted"] }); } catch { setMsg("Payment could not be confirmed."); } finally { setBusy(false); } }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4 backdrop-blur" role="dialog" aria-modal="true">
    <div className="w-full max-w-md rounded-md border bg-card p-6 shadow-xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="font-display text-xl font-semibold">Upgrade plan</h2><p className="text-sm text-muted-foreground">{org.name}</p></div><Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}><X /></Button></div>
      <p className="mt-3 rounded-md border border-primary/30 bg-primary/10 p-2 text-xs">Test mode — no real money is charged.</p>
      {done ? <div className="mt-5"><p className="flex items-center gap-2 font-semibold text-primary"><BadgeCheck />Your plan is now active!</p><p className="mt-1 text-sm text-muted-foreground">{options.find((o) => o.id === plan)?.name ?? "New plan"} is now on this workspace.</p><Button className="mt-4 w-full" onClick={onClose}>Done</Button></div>
      : order ? <div className="mt-5"><p className="text-sm">Pay <strong>₹{order.amountInr.toLocaleString("en-IN")}</strong> for {options.find((o) => o.id === plan)?.name}.</p><div className="mt-4 flex gap-2"><Button className="flex-1" disabled={busy} onClick={() => void pay()}>{busy && <LoaderCircle className="animate-spin" />}Pay (test)</Button><Button variant="outline" onClick={() => setOrder(null)}>Back</Button></div></div>
      : <div className="mt-5 space-y-2">{options.map((o) => <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 ${plan === o.id ? "border-primary ring-1 ring-primary" : ""}`}><input type="radio" name="plan" checked={plan === o.id} onChange={() => setPlan(o.id)} /><div className="mr-auto"><p className="font-medium">{o.name}</p>{o.limit != null && <p className="text-xs text-muted-foreground">Up to {o.limit.toLocaleString("en-IN")} certificates</p>}</div><p className="text-right font-semibold">{o.price != null ? `₹${o.price.toLocaleString("en-IN")}` : "—"}<span className="block text-xs font-normal text-muted-foreground">{o.per}</span></p></label>)}
        {options.length === 0 && <p className="text-sm text-muted-foreground">You are already on our top self-serve plan. For more, please talk to us about Enterprise.</p>}
        {options.length > 0 && <Button className="mt-3 w-full" disabled={busy} onClick={() => void go()}>{busy && <LoaderCircle className="animate-spin" />}Continue to payment</Button>}</div>}
      {msg && <p role="status" className="mt-3 text-sm text-destructive">{msg}</p>}
    </div></div>;
}

function HostedEvents() {
  const fetchWs = useServerFn(getMyHostedWorkspaces);
  const q = useQuery({ queryKey: ["my-hosted"], queryFn: () => fetchWs() });
  const [upgrade, setUpgrade] = useState<{ id: string; name: string; tier: string } | null>(null);
  if (!q.data?.length) return null;
  return <section className="mt-8"><h2 className="font-display text-xl font-semibold">Events I host</h2>
    {upgrade && <UpgradeDialog org={upgrade} onClose={() => setUpgrade(null)} />}
    {q.data.map((w) => <div key={w.id} className="mt-3 rounded-md border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b p-4">
        <div className="mr-auto"><p className="font-semibold">{w.name}</p><p className="text-xs text-muted-foreground">{TIER_LABEL[w.tier] ?? w.tier} plan · {w.events.length} events</p></div>
        {w.tier !== "enterprise" && w.tier !== "institutional_pro" && <Button size="sm" variant="secondary" onClick={() => setUpgrade({ id: w.id, name: w.name, tier: w.tier })}>Upgrade plan</Button>}
        <Button asChild size="sm"><Link to="/admin/events"><Plus />New event</Link></Button>
        <Button asChild size="sm" variant="outline"><Link to="/admin"><Building2 />Manage</Link></Button>
      </div>
      {w.events.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No events yet. Create your first event.</p> :
        <ul className="divide-y">{w.events.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-3 p-4">
          <div className="mr-auto min-w-0"><Link to="/admin/hub/$eventId" params={{ eventId: e.id }} className="font-medium hover:text-primary">{e.title}</Link>
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{fmt(e.startDate)}</span><span className="inline-flex items-center gap-1"><Users className="size-3.5" />{e.registrations} registered</span></p></div>
          <span className={`rounded-md px-2 py-1 text-xs font-medium ${e.isCompleted ? "bg-muted" : e.isPublished ? "bg-primary/10 text-primary" : "bg-accent text-accent-foreground"}`}>{e.isCompleted ? "Completed" : e.isPublished ? "Live" : "Draft"}</span>
        </li>)}</ul>}
    </div>)}
  </section>;
}

function HostCard({ onStart }: { onStart: () => void }) {
  const limits = useServerFn(getPublicPlanLimits);
  const q = useQuery({ queryKey: ["public-plan-limits"], queryFn: () => limits() });
  const free = q.data?.free;
  return <section className="mt-6 rounded-md border border-primary/30 bg-primary/5 p-5 sm:p-6">
    <p className="text-sm font-semibold text-primary">Host your own event</p>
    <h2 className="mt-1 font-display text-xl font-semibold">Give certificates to your own participants — free</h2>
    <p className="mt-2 text-sm text-muted-foreground">Create a free workspace for your school, college, club or group{free != null ? ` and issue up to ${free.toLocaleString("en-IN")} certificates every month at no cost` : ""}. It takes less than a minute.</p>
    <Button className="mt-4" onClick={onStart}><Building2 />Start my free workspace</Button>
  </section>;
}

function WorkspaceDialog({ onClose }: { onClose: () => void }) {
  const create = useServerFn(createMyWorkspace);
  const navigate = useNavigate(); const qc = useQueryClient();
  const [name, setName] = useState(""); const [mobile, setMobile] = useState("");
  const [err, setErr] = useState(""); const [saving, setSaving] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setErr("");
    try {
      const r = await create({ data: { name, mobile: mobile.replace(/\D/g, "").slice(-10) } });
      if (!r.ok) { setErr(r.message); return; }
      await qc.invalidateQueries();
      void navigate({ to: "/admin/events" });
    } catch { setErr("Please check the name and a valid 10-digit mobile number."); } finally { setSaving(false); }
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-label="Start your free workspace">
    <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-md border bg-card p-5 shadow-lg">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Start your free workspace</h2>
        <p className="text-sm text-muted-foreground">You can add your logo and team members later.</p></div>
        <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label="Close"><X /></Button></div>
      <label className="block text-sm font-medium">Name of your school, college, club or group<Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} placeholder="e.g. Green Valley Public School" /></label>
      <label className="block text-sm font-medium">Your mobile number<Input className="mt-1" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} required placeholder="10-digit mobile number" />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">We send a one-time code here when you open your workspace, to keep it safe.</span></label>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={saving}>{saving && <LoaderCircle className="animate-spin" />}Create workspace</Button></div>
    </form></div>;
}
