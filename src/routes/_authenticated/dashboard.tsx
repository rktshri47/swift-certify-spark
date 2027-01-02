import { eventDateRange, eventWhen, isEventOver } from "@/lib/event-dates";
import { EditOrgDialog } from "@/components/EditOrgButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createFileRoute, Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useLayoutEffect, useState } from "react";
import { FileText, CurrencyInr as IndianRupee, Info, DotsThreeVertical as MoreVertical, Lightning as Zap, ArrowLeft, ArrowRight, CaretRight, Certificate as Award, SealCheck as BadgeCheck, Buildings as Building2, CalendarDots as CalendarDays, Clock as Clock3, DownloadSimple as Download, CircleNotch as LoaderCircle, SignOut as LogOut, MapPin, PencilSimple as Pencil, Plus, QrCode, ShieldCheck, Ticket, SquaresFour, UserCircle, Users, X, Gauge } from "@phosphor-icons/react";
import { AppFrame, FrameTitle, NavGroup, WorkspaceCard, navRow, navRowOn, switchTile } from "@/components/AppFrame";
import { LiveIcon } from "@/components/LiveIcon";
import { ListSkeleton, PageEnter } from "@/components/PageEnter";
import { PageTitle } from "@/components/PageTitle";
import { ProfilePanel } from "@/components/ProfilePanel";
import { WalletPill } from "@/components/WalletPill";
import { StatTile } from "@/components/StatTile";
import { JoinOnline } from "@/components/JoinOnline";
import { GroupDialog, GroupMenuItems, GroupStep, type GroupAct } from "@/components/GroupStep";
import { useSignOut } from "@/hooks/use-session";
import { MobileBar } from "@/components/MobileBar";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FeeBreakup } from "@/components/FeeBreakup";
import { rupees } from "@/lib/convenience-fee";
import { cancelMyRegistration, setMyFeeCategory, payMyFeeDemo, startMyFeePayment, confirmMyFeePayment, correctMyName, getMyAccount, openMyCertificate, type IssuedCertificate, type MyRegistration } from "@/lib/certificate.functions";
import type { CertificateTemplate } from "@/lib/certificate-template";
import { getMyHostedWorkspaces } from "@/lib/onboarding.functions";
import { TIER_LABEL, UpgradeDialog, WorkspaceDialog } from "@/components/OrgDialogs";
import { PLATFORM_SCOPE, setActiveOrgId, useActiveOrgId } from "@/hooks/use-active-org";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { AccountPhoto } from "@/components/AccountPhoto";
import { accountCounts, isUpcoming } from "@/lib/account-counts";
import { planDay } from "@/lib/plan-validity";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "My account — Utsara" },
    { name: "description", content: "Your Utsara role, upcoming events, entry passes and certificates in one place." },
    { property: "og:title", content: "My account — Utsara" },
    { property: "og:description", content: "Your upcoming events, entry passes and certificates." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

const PAPER_STATUS: Record<string, string> = { submitted: "Under review", accepted_oral: "Accepted (oral)", accepted_poster: "Accepted (poster)", revision_needed: "Correction needed", rejected: "Not selected" };
const ROLE_LABEL: Record<string, string> = { platform_admin: "Platform admin", org_admin: "Organization admin", event_manager: "Event manager", volunteer: "Volunteer" };

/** The page shows everything, or one section on its own when the address ends in its name. */
type View = "all" | "hosted" | "upcoming" | "certificates" | "profile";
const VIEWS: Record<Exclude<View, "all">, string> = { hosted: "My events", upcoming: "Upcoming", certificates: "My certificates", profile: "My profile" };

function Dashboard() {
  const fetchAccount = useServerFn(getMyAccount);
  const open = useServerFn(openMyCertificate);
  const q = useQuery({ queryKey: ["my-account"], queryFn: () => fetchAccount() });
  const fetchWorkspaces = useServerFn(getMyHostedWorkspaces);
  const hostedQuery = useQuery({ queryKey: ["my-hosted"], queryFn: () => fetchWorkspaces() });
  const [pass, setPass] = useState<MyRegistration | null>(null);
  const [fix, setFix] = useState<MyRegistration | null>(null);
  const [groupAct, setGroupAct] = useState<{ reg: MyRegistration; act: GroupAct } | null>(null);
  const [cert, setCert] = useState<{ c: IssuedCertificate; t: CertificateTemplate | null } | null>(null);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState("");

  async function openCert(id: string) {
    setBusy(id); setMsg("");
    try { const r = await open({ data: { participantId: id } }); if (r.ok) setCert({ c: r.certificate, t: r.template ?? null }); else setMsg(r.message); }
    catch { setMsg("Something went wrong. Please try again."); } finally { setBusy(""); }
  }

  const data = q.data;
  const regs = data?.registrations ?? [];
  const upcoming = regs.filter((r) => isUpcoming(r));
  // Ended, but not closed by the organiser yet, so there is no certificate to show.
  const ended = regs.filter((r) => r.isPublished && !r.isCompleted && !r.issued && !isUpcoming(r));
  const past = regs.filter((r) => r.isCompleted || r.issued);
  const counts = accountCounts(regs, hostedQuery.data ?? []);
  const isStaff = (data?.roles.length ?? 0) > 0;
  const isPlatformAdmin = data?.roles.some((r) => r.role === "platform_admin") ?? false;
  const ownsWorkspace = data?.roles.some((r) => r.role === "org_admin" || r.role === "platform_admin") ?? false;
  const [startWs, setStartWs] = useState(false);

  const signOut = useSignOut();
  const { user } = Route.useRouteContext();
  const profileName = [user?.user_metadata?.["full_name"], user?.user_metadata?.["name"]].find((v): v is string => typeof v === "string" && v.trim() !== "") ?? null;
  const hash = useRouterState({ select: (s) => s.location.hash });
  const view: View = hash in VIEWS ? (hash as View) : "all";
  const screen = cert ? `certificate-${cert.c.certificateId}` : view;
  // Every section, and an opened certificate, starts at the top of the page.
  useEffect(() => { setCert(null); }, [view]);
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [screen]);
  const [activeOrg] = useActiveOrgId();
  const workspace = hostedQuery.data?.find((w) => w.id === activeOrg) ?? hostedQuery.data?.[0];
  const roles = data?.roles.map((r) => r.role as string) ?? (q.isError ? [] : undefined);
  // Opens the organizer's own workspace; the SuperAdmin console has its own button.
  const openOrganizer = () => { if (workspace) setActiveOrgId(workspace.id); };
  const jump = (id: View, label: string, Icon: typeof Ticket, n: number | null) => <Link to="/dashboard" {...(id === "all" ? {} : { hash: id })} hashScrollIntoView={false} activeOptions={{ includeHash: true }} aria-current={view === id ? "page" : undefined} className={`${navRow} ${view === id ? navRowOn : ""}`} onClick={() => setCert(null)}><LiveIcon icon={Icon}/>{label}{n != null && <span className="ml-auto text-xs tabular-nums text-frame-foreground/65">{n}</span>}</Link>;

  return <><AppFrame onSignOut={() => void signOut()} left={<FrameTitle className={roles?.length === 0 ? "" : "max-sm:hidden"}>My account</FrameTitle>}
    right={<><WalletPill roles={roles} className="border-frame-foreground/20 bg-frame-foreground/8 hover:bg-frame-foreground/15"/>
      {isStaff && <Link to="/admin" onClick={openOrganizer} title="Organizer dashboard" className={`${switchTile} rounded-lg ring-frame-foreground/60 transition-colors sm:h-9 sm:flex-row sm:gap-2 sm:rounded-full sm:border sm:border-frame-foreground/20 sm:bg-frame-foreground/8 sm:px-3 sm:text-sm sm:hover:bg-frame-foreground/15`}><LiveIcon icon={Gauge} className="size-6 sm:size-5"/>Organizer</Link>}</>} nav={<>
    {workspace && <Link to="/admin" onClick={() => setActiveOrgId(workspace.id)} aria-label={`Open ${workspace.name}`} className="mb-5 block rounded-xl outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-frame-foreground/60"><WorkspaceCard name={workspace.name} note={`${TIER_LABEL[workspace.tier] ?? workspace.tier} plan`}/></Link>}
    <NavGroup title="Overview">
      {jump("all", "Overview", SquaresFour, null)}
      {isStaff && jump("hosted", "My events", Building2, hostedQuery.data ? counts.hosted : null)}
      {jump("upcoming", "Upcoming", Ticket, data ? counts.upcoming : null)}
      {jump("certificates", "My certificates", Award, data ? counts.certificates : null)}
    </NavGroup>
    <NavGroup title="Events">
      <Link to="/events" className={navRow}><LiveIcon icon={CalendarDays}/>Browse events</Link>
      {isStaff && <Link to="/admin" onClick={openOrganizer} className={navRow}><LiveIcon icon={Gauge}/>Organizer dashboard</Link>}
    </NavGroup>
    <NavGroup title="Account">{jump("profile", "My profile", UserCircle, null)}</NavGroup></>}><main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8"><PageEnter on={screen} lift>
    {screen !== "all" && <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"><Link to="/dashboard" hashScrollIntoView={false} activeOptions={{ includeHash: true }} onClick={() => setCert(null)} className="font-medium hover:text-foreground">My account</Link><CaretRight className="size-3.5" />{cert && view !== "all" ? <button type="button" onClick={() => setCert(null)} className="font-medium hover:text-foreground">{VIEWS[view]}</button> : cert ? null : view !== "all" && <span aria-current="page" className="font-medium text-foreground">{VIEWS[view]}</span>}{cert && <>{view !== "all" && <CaretRight className="size-3.5" />}<span aria-current="page" className="font-medium text-foreground">{cert.c.eventTitle}</span></>}</nav>}
    {screen === "all" && <section aria-label="Account profile" className="border-b pb-6">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <AccountPhoto />
        <div className="min-w-0">
          <PageTitle>Welcome back</PageTitle>
          <p className="mt-1.5 break-all text-sm text-muted-foreground">{data?.email ?? "Your account"}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {isStaff ? [...new Set((data?.roles ?? []).map((r) => r.role))].map((role) => <span key={role} className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"><ShieldCheck className="size-3.5 shrink-0" />{role === "platform_admin" ? "SuperAdmin" : ROLE_LABEL[role] ?? role}</span>)
              : <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium"><BadgeCheck className="size-3.5" />Participant</span>}
            <Link to="/dashboard" hash="profile" hashScrollIntoView={false} activeOptions={{ includeHash: true }} className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-primary underline-offset-4 hover:underline">View profile<CaretRight className="size-3" /></Link>
          </div>
        </div>
      </div>
      {isPlatformAdmin && <div className="mt-3"><Button asChild size="sm" variant="outline"><Link to="/admin" onClick={() => setActiveOrgId(PLATFORM_SCOPE)}><Building2 />SuperAdmin</Link></Button></div>}
    </section>}

    {data && !ownsWorkspace && screen === "all" && <HostCard onStart={() => setStartWs(true)} />}
    {data && screen === "all" && <JumpChips hosted={isStaff} hostedCount={hostedQuery.data ? counts.hosted : null} upcoming={counts.upcoming} certs={counts.certificates} />}
    {data && isStaff && !cert && (view === "all" || view === "hosted") && <HostedEvents page={view === "hosted"} onNewOrg={ownsWorkspace ? () => setStartWs(true) : undefined} />}

    {msg && <p role="alert" className="mt-4 rounded-2xl bg-muted p-3 text-sm">{msg}</p>}

    {cert ? <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="min-w-0 break-words font-display text-2xl font-semibold leading-tight md:text-3xl">{cert.c.eventTitle}</h1><Button variant="outline" size="sm" onClick={() => setCert(null)}><ArrowLeft />Back</Button></div>
      <div className="mx-auto max-w-5xl space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <CertificateRenderer participant={cert.c} template={cert.t} />
      <Link to="/verify/$certificateId" params={{ certificateId: cert.c.certificateId }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Public verification page <ArrowRight className="size-4" /></Link></div>
    </section> : view === "profile" ? <ProfilePanel name={profileName} email={data?.email ?? user?.email ?? null} roles={(data?.roles ?? []).map((r) => ({ label: r.role === "platform_admin" ? "SuperAdmin" : ROLE_LABEL[r.role] ?? r.role, organization: r.organization }))} onSignOut={() => void signOut()} /> : q.isLoading ? <div className="mt-6">{view === "all" && <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl border bg-card motion-reduce:animate-none"/>)}</div>}<ListSkeleton rows={3}/></div>
    : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Your account details could not be loaded.</p> : <>
      {(view === "all" || view === "upcoming") && <Section page={view === "upcoming"} id="upcoming" tone="upcoming" title="Upcoming" empty="You have no upcoming registrations." emptyAction={<Button asChild size="sm" variant="outline"><Link to="/events"><CalendarDays />Browse events</Link></Button>} items={upcoming} render={(r) => <>
        <JoinOnline reg={r} onJoined={() => void q.refetch()} />
        <Button size="sm" variant="soft" onClick={() => setPass(r)}><QrCode />Entry pass</Button>
        <FeeStep reg={r} onSaved={() => void q.refetch()} />
        {r.paper && <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-medium"><FileText className="size-3.5" />Paper · {PAPER_STATUS[r.paper.status] ?? r.paper.status}</span>}
        <GroupStep reg={r} onAct={(act) => setGroupAct({ reg: r, act })} />
      </>} menu={(r) => <>
        {r.paper ? <DropdownMenuItem asChild><Link to="/events/$slug/abstract" params={{ slug: r.eventSlug }}><FileText />Edit abstract</Link></DropdownMenuItem>
          : r.allowPapers && !r.issued && (r.role === "participant" || r.role === "presenter") && <DropdownMenuItem asChild><Link to="/events/$slug/abstract" params={{ slug: r.eventSlug }}><FileText />Submit paper</Link></DropdownMenuItem>}
        <DropdownMenuItem asChild><Link to="/events/$slug" params={{ slug: r.eventSlug }}><Info />Event details</Link></DropdownMenuItem>
        <GroupMenuItems reg={r} onAct={(act) => setGroupAct({ reg: r, act })} />
        <CancelItem reg={r} onDone={(m) => { setMsg(m); void q.refetch(); }} />
      </>} />}
      {(view === "all" || view === "upcoming") && ended.length > 0 && <Section page={false} id="past" tone="upcoming" title="Past" empty="" items={ended} render={(r) => <>
        {r.hasRecordingLink && <JoinOnline reg={r} onJoined={() => void q.refetch()} />}
        <FeeStep reg={r} onSaved={() => void q.refetch()} />
        <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"><Clock3 className="size-3" />{r.checkedIn ? "Attended · certificate not ready yet" : "Not checked in"}</span>
        <GroupStep reg={r} onAct={(act) => setGroupAct({ reg: r, act })} />
      </>} menu={(r) => <><DropdownMenuItem asChild><Link to="/events/$slug" params={{ slug: r.eventSlug }}><Info />Event details</Link></DropdownMenuItem><GroupMenuItems reg={r} onAct={(act) => setGroupAct({ reg: r, act })} /></>} />}
      {(view === "all" || view === "certificates") && <Section page={view === "certificates"} id="certificates" tone="certs" title="My certificates" count={counts.certificates} empty="Certificates appear here after events you attended end." items={past} render={(r) => <>
        {r.isCompleted && r.hasRecordingLink && <JoinOnline reg={r} onJoined={() => void q.refetch()} />}
        {r.checkedIn && r.feePending !== null && !r.issued
        ? <span className="flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"><Clock3 className="size-3" />Fee pending{r.feePending ? `: ₹${r.feePending}` : ""} — contact the organizer</span>
        : r.checkedIn || r.issued
        ? <>{r.correctionUntil && <Button size="sm" variant="outline" onClick={() => setFix(r)}><Pencil />Fix name ({hoursLeft(r.correctionUntil)}h left)</Button>}
          <Button size="sm" disabled={!!busy} onClick={() => { if (r.correctionUntil && !window.confirm(`Your certificate will show "${r.name}". After you open it, the name is locked permanently. Continue?`)) return; void openCert(r.participantId); }}>{busy === r.participantId ? <LoaderCircle className="animate-spin" /> : <Download />}{r.issued ? "Open certificate" : "Get certificate"}</Button></>
        : <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"><Clock3 className="size-3" />Not checked in</span>}</>} />}
    </>}
  </PageEnter></main></AppFrame>
  {startWs && <WorkspaceDialog onClose={() => setStartWs(false)} />}
  {pass && <PassDialog reg={pass} onClose={() => setPass(null)} />}
  {groupAct && <GroupDialog reg={groupAct.reg} act={groupAct.act} onClose={() => setGroupAct(null)} onDone={() => { setGroupAct(null); void q.refetch(); }} />}
  {fix && <FixNameDialog reg={fix} onClose={() => setFix(null)} onSaved={() => { setFix(null); setMsg("Your name was corrected."); void q.refetch(); }} />}
  <MobileBar /></>;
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
    <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-5 shadow-lg">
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

type Tone = "host" | "upcoming" | "certs";
const TONE: Record<Tone, { badge: string; bar: string; frame: string; text: string; Icon: typeof Building2 }> = {
  host: { badge: "icon-tile [--t:var(--tone-host)]", bar: "bg-tone-host/10", frame: "border-tone-host/40", text: "text-tone-host", Icon: Building2 },
  upcoming: { badge: "icon-tile [--t:var(--tone-upcoming)]", bar: "bg-tone-upcoming/10", frame: "border-tone-upcoming/40", text: "text-tone-upcoming", Icon: Ticket },
  certs: { badge: "icon-tile [--t:var(--tone-certs)]", bar: "bg-tone-certs/10", frame: "border-tone-certs/40", text: "text-tone-certs", Icon: Award },
};

function SectionHead({ tone, title, count, action, page = false }: { tone: Tone; title: string; count?: number; action?: React.ReactNode; page?: boolean }) {
  const t = TONE[tone];
  // On its own page the section's name is the page heading.
  if (page) return <div className="live mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
    <span className={`grid size-12 shrink-0 place-items-center rounded-[0.9rem] ${t.badge}`}><LiveIcon icon={t.Icon} className="size-6"/></span>
    <PageTitle className="min-w-0" after={count != null && <span className="ml-3 align-middle font-sans text-lg font-normal tracking-normal text-muted-foreground">({count})</span>}>{title}</PageTitle>
    {action && <div className="ml-auto shrink-0">{action}</div>}
  </div>;
  return <div className={`live flex items-center gap-3 rounded-xl px-3 py-2.5 ${t.bar}`}>
    <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${t.badge}`}><LiveIcon icon={t.Icon}/></span>
    <h2 className="min-w-0 font-display text-lg font-semibold">{title}{count != null && <span className="ml-2 text-base font-normal text-muted-foreground">({count})</span>}</h2>
    {action && <div className="ml-auto shrink-0">{action}</div>}
  </div>;
}

/** Extra actions of a row sit behind one three-dot button, so only the main action stays in view. */
function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return <DropdownMenu modal={false}><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-8 shrink-0" aria-label={label}><MoreVertical /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-52">{children}</DropdownMenuContent></DropdownMenu>;
}

function Section({ id, tone, title, empty, emptyAction, items, count, render, menu, page }: { page: boolean; id: string; tone: Tone; title: string; empty: string; emptyAction?: React.ReactNode; items: MyRegistration[]; count?: number; render: (r: MyRegistration) => React.ReactNode; menu?: (r: MyRegistration) => React.ReactNode }) {
  return <section id={id} className={page ? "" : "mt-8 scroll-mt-20"}>
    <SectionHead page={page} tone={tone} title={title} count={count ?? items.length} />
    {items.length === 0 ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed bg-card/60 p-4 text-sm text-muted-foreground"><p>{empty}</p>{emptyAction}</div> :
      <ul className={`mt-3 divide-y overflow-hidden rounded-2xl border bg-card ${TONE[tone].frame}`}>{items.map((r) => <li key={r.participantId} className="p-3 sm:p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="min-w-0"><p title={r.eventTitle} className="line-clamp-2 break-words font-semibold">{r.eventTitle}</p>
            <p title={r.organizationName} className="mt-0.5 line-clamp-2 break-words text-sm text-muted-foreground">{r.organizationName}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{eventWhen(r.startDate, r.endDate)}</span>{r.venue && <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="size-3.5 shrink-0" /><span className="truncate">{r.venue}</span></span>}</p>
            <p className="mt-1 truncate text-xs tabular-nums tracking-wide text-muted-foreground">{r.registrationId} · {r.name}</p></div>
          {menu && <RowMenu label={`More for ${r.eventTitle}`}>{menu(r)}</RowMenu>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">{render(r)}</div></li>)}</ul>}
  </section>;
}

function JumpChips({ hosted, hostedCount, upcoming, certs }: { hosted: boolean; hostedCount: number | null; upcoming: number; certs: number }) {
  const tile = "rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return <nav aria-label="Jump to section" className={`mt-6 grid gap-3 ${hosted ? "grid-cols-2 sm:grid-cols-3 [&>:last-child]:col-span-2 sm:[&>:last-child]:col-span-1" : "grid-cols-2"}`}>
    {hosted && <Link to="/dashboard" hash="hosted" hashScrollIntoView={false} activeOptions={{ includeHash: true }} className={tile}><StatTile icon={Building2} tint="orange" value={hostedCount ?? "…"} label="My events"/></Link>}
    <Link to="/dashboard" hash="upcoming" hashScrollIntoView={false} activeOptions={{ includeHash: true }} className={tile}><StatTile icon={Ticket} tint="blue" value={upcoming} label="Upcoming"/></Link>
    <Link to="/dashboard" hash="certificates" hashScrollIntoView={false} activeOptions={{ includeHash: true }} className={tile}><StatTile icon={Award} tint="teal" value={certs} label="Certificates"/></Link>
  </nav>;
}

function PassDialog({ reg, onClose }: { reg: MyRegistration; onClose: () => void }) {
  const [src, setSrc] = useState("");
  useEffect(() => { void import("qrcode").then((m) => m.default.toDataURL(reg.registrationId, { margin: 1, width: 480 })).then(setSrc); }, [reg.registrationId]);
  return <div role="dialog" aria-modal="true" aria-label="Entry pass" className="fixed inset-0 z-[60] grid place-items-center bg-background/80 p-4 backdrop-blur" onClick={onClose}>
    <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-end"><Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}><X /></Button></div>
      <p className="text-sm font-semibold uppercase text-primary">Entry pass</p>
      <h3 className="mt-1 font-display text-xl font-semibold">{reg.eventTitle}</h3>
      <p className="text-sm text-muted-foreground">{reg.name}</p>
      <div className="mx-auto mt-5 aspect-square w-64 rounded-md bg-card p-2">{src ? <img src={src} alt="Entry QR code" className="size-full" /> : <LoaderCircle className="mx-auto mt-24 animate-spin" />}</div>
      <p className="mt-4 font-display text-lg font-semibold tabular-nums tracking-widest">{reg.registrationId}</p>
      <p className="mt-1 text-xs text-muted-foreground">Show this at the gate to check in.</p>
      <Button asChild className="mt-4 w-full"><Link to="/pass/$registrationId" params={{ registrationId: reg.registrationId }}>Open full pass (print / save)</Link></Button>
    </div></div>;
}


function HostedEvents({ onNewOrg, page }: { page: boolean; onNewOrg?: (() => void) | undefined }) {
  const fetchWs = useServerFn(getMyHostedWorkspaces);
  const q = useQuery({ queryKey: ["my-hosted"], queryFn: () => fetchWs() });
  const [upgrade, setUpgrade] = useState<{ id: string; name: string; tier: string; validTill?: string | null } | null>(null);
  const [rename, setRename] = useState<string | null>(null);
  if (!q.data?.length) return <section id="hosted" className={page ? "" : "mt-8 scroll-mt-20"}><SectionHead page={page} tone="host" title="My events" {...(q.isLoading ? {} : { count: 0 })} />{q.isLoading && <ListSkeleton rows={1}/>}<p className="mt-3 text-sm text-muted-foreground">{q.isLoading ? null : q.isError ? "Your events could not be loaded." : "No hosted events yet."}</p></section>;
  return <section id="hosted" className={page ? "" : "mt-8 scroll-mt-20"}>
    <SectionHead page={page} tone="host" title="My events" count={accountCounts([], q.data).hosted} action={onNewOrg && <Button size="sm" variant="outline" onClick={onNewOrg}><Plus /><span className="sm:hidden">Org</span><span className="hidden sm:inline">New organization</span></Button>} />
    {upgrade && <UpgradeDialog org={upgrade} validTill={upgrade.validTill ?? null} onClose={() => setUpgrade(null)} />}
    {rename && <EditOrgDialog organizationId={rename} onClose={() => setRename(null)} />}
    {q.data.map((w) => {
      const canPlan = w.tier === "institutional_pro" ? w.plan.state === "ending" : w.tier !== "enterprise";
      const planWord = w.plan.state === "none" ? "Upgrade" : "Renew";
      const openPlan = () => setUpgrade({ id: w.id, name: w.name, tier: w.tier, validTill: w.plan.validTill });
      return <div key={w.id} className="mt-3 overflow-hidden rounded-2xl border-2 border-tone-host/40 bg-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-tone-host/30 bg-tone-host/10 p-3 sm:p-4">
        <div className="min-w-0"><p title={w.name} className="line-clamp-2 break-words font-display text-base font-semibold sm:text-lg">{w.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground"><span className="rounded-full bg-card px-2 py-0.5 font-medium text-foreground">{TIER_LABEL[w.tier] ?? w.tier} plan</span>{w.plan.state !== "none" && <span className={w.plan.state === "active" ? "" : "font-medium text-destructive"}>{w.plan.state === "expired" ? `${TIER_LABEL[w.plan.plan ?? ""] ?? "Plan"} ended ${planDay(w.plan.validTill)}` : `Valid till ${planDay(w.plan.validTill)}`}</span>}<span>{w.events.length} events</span>{w.passes > 0 && <span className="rounded-full bg-card px-2 py-0.5 font-medium text-foreground">{w.passes} Standard pass{w.passes > 1 ? "es" : ""} left</span>}{w.conferencePasses > 0 && <span className="rounded-full bg-card px-2 py-0.5 font-medium text-foreground">{w.conferencePasses} Conference Pro pass{w.conferencePasses > 1 ? "es" : ""} left</span>}</p></div>
        <div className="flex shrink-0 items-center gap-1">
          <Button asChild size="sm" variant="soft"><Link to="/admin/events" search={{ eventId: "new" }} onClick={() => setActiveOrgId(w.id)}><Plus /><span className="sm:hidden">New</span><span className="hidden sm:inline">New event</span></Link></Button>
          <RowMenu label={`More for ${w.name}`}>
            <DropdownMenuItem asChild><Link to="/admin" onClick={() => setActiveOrgId(w.id)}><Building2 />Manage</Link></DropdownMenuItem>
            {w.canEdit && <DropdownMenuItem onSelect={() => setRename(w.id)}><Pencil />Rename</DropdownMenuItem>}
            {canPlan && <DropdownMenuItem onSelect={openPlan}><Zap />{planWord} plan</DropdownMenuItem>}
          </RowMenu>
        </div>
      </div>
      {w.events.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No events yet. Create your first event.</p> :
        <ul className="divide-y">{w.events.map((e) => <li key={e.id} className="p-3 sm:p-4">
          <div className="min-w-0"><Link to="/admin/hub/$eventId" params={{ eventId: e.id }} onClick={() => setActiveOrgId(w.id)} title={e.title} className="line-clamp-2 break-words font-medium hover:text-primary">{e.title}</Link>
            <p className="mt-0.5 flex items-center gap-x-3 whitespace-nowrap text-xs text-muted-foreground sm:text-sm"><span className="inline-flex min-w-0 items-center gap-1"><CalendarDays className="size-3.5 shrink-0" /><span className="truncate">{eventDateRange(e.startDate, e.endDate)}</span></span><span className="inline-flex shrink-0 items-center gap-1"><Users className="size-3.5" />{e.registrations} registered</span></p></div>
          <div className="mt-2 flex items-center gap-2">
            <span className={`w-[5.25rem] rounded-md px-2 py-1 text-center text-xs font-medium ${e.isCompleted ? "bg-muted text-muted-foreground" : e.isPublished ? "bg-primary/10 text-primary" : "bg-accent text-accent-foreground"}`}>{e.isCompleted ? "Completed" : !e.isPublished ? "Draft" : isEventOver(e.startDate, e.endDate) ? "Ended" : "Live"}</span>
            <Button asChild size="sm" variant="soft"><Link to="/admin/hub/$eventId" params={{ eventId: e.id }} onClick={() => setActiveOrgId(w.id)} aria-label={`Open Event Hub: ${e.title}`}>Open Event Hub<ArrowRight /></Link></Button>
          </div>
        </li>)}</ul>}
    </div>; })}
  </section>;
}

function HostCard({ onStart }: { onStart: () => void }) {
  const limits = useServerFn(getPublicPlanLimits);
  const q = useQuery({ queryKey: ["public-plan-limits"], queryFn: () => limits() });
  const free = q.data?.free;
  return <section className="mt-6 rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:p-6">
    <p className="text-sm font-semibold text-primary">Host your own event</p>
    <h2 className="mt-1 font-display text-xl font-semibold">Give certificates to your own participants — free</h2>
    <p className="mt-2 text-sm text-muted-foreground">Create a free workspace for your school, college, club or group{free != null ? ` and issue up to ${free.toLocaleString("en-IN")} certificates every month at no cost` : ""}. It takes less than a minute.</p>
    <Button className="mt-4" onClick={onStart}><Building2 />Start my free workspace</Button>
  </section>;
}


function FeeStep({ reg, onSaved }: { reg: MyRegistration; onSaved: () => void }) {
  const save = useServerFn(setMyFeeCategory); const pay = useServerFn(payMyFeeDemo); const start = useServerFn(startMyFeePayment); const confirmPay = useServerFn(confirmMyFeePayment);
  const [live, setLive] = useState<boolean | null>(null);
  async function payDemo() {
    setBusy(true); setErr("");
    try {
      const o = await start({ data: { participantId: reg.participantId } });
      if (!o.ok) { setErr(o.message); return; }
      if (o.live) {
        setLive(true);
        const { openRazorpay } = await import("@/lib/razorpay-checkout");
        const proof = await openRazorpay({ keyId: o.keyId, orderId: o.orderId, amountPaise: o.amountPaise, description: o.description, prefill: o.prefill });
        if (!proof) { setErr("Payment was cancelled."); return; }
        const r = await confirmPay({ data: proof }); if (r.ok) onSaved(); else setErr(r.message); return;
      }
      setLive(false);
      const r = await pay({ data: { participantId: reg.participantId } }); if (r.ok) onSaved(); else setErr(r.message);
    } catch { setErr("Payment could not be completed."); } finally { setBusy(false); }
  }
  const [cat, setCat] = useState(reg.feeCategory ?? ""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  if (!reg.isPaid || reg.paymentStatus === "not_required") return <p className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><BadgeCheck className="size-3.5" />Free entry</p>;
  if (reg.paymentStatus === "paid" || reg.paymentStatus === "exempt") return <p className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><BadgeCheck className="size-3.5" />{reg.paymentStatus === "exempt" ? "Fee waived" : `Fee paid${reg.amountPaid ? `: ${rupees(reg.amountPaid)}` : ""}`}</p>;
  const needsCat = reg.feeTiers.length > 0 && !reg.feeCategory;
  const onlineTotal = (reg.feePending ?? 0) + reg.convenienceFee;
  async function choose() {
    if (!cat) return; setBusy(true); setErr("");
    try { const r = await save({ data: { participantId: reg.participantId, category: cat } }); if (r.ok) onSaved(); else setErr(r.message); } finally { setBusy(false); }
  }
  return <div className="w-full rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
    <p className="flex items-center gap-1 font-semibold"><IndianRupee className="size-4" />Registration fee</p>
    {reg.feeTiers.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-2">
      <select aria-label="I am registering as" value={cat} onChange={(e) => setCat(e.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm">
        <option value="">Choose your category</option>{reg.feeTiers.map((t) => <option key={t.name} value={t.name}>{t.name} — ₹{t.fee.toLocaleString("en-IN")}</option>)}
      </select>
      {cat !== (reg.feeCategory ?? "") && <Button size="sm" disabled={!cat || busy} onClick={() => void choose()}>{busy && <LoaderCircle className="animate-spin" />}Save</Button>}
    </div>}
    {needsCat ? <p className="mt-2 text-xs text-muted-foreground">Choose your category to see the fee you need to pay.</p>
      : <><p className="mt-2"><span className="font-semibold text-destructive">Fee to pay: ₹{(reg.feePending ?? 0).toLocaleString("en-IN")}</span>{reg.feeCategory ? ` (${reg.feeCategory})` : ""}. Pay now, or at the event desk. Your certificate opens once the fee is paid.</p>
        {reg.convenienceFee > 0 && <div className="mt-2 max-w-sm space-y-1"><FeeBreakup fee={reg.feePending ?? 0} convenienceFee={reg.convenienceFee} total={onlineTotal} /><p className="text-xs text-muted-foreground">The convenience fee is only for paying online.</p></div>}
        <div className="mt-2 flex flex-wrap items-center gap-2"><Button size="sm" disabled={busy || cat !== (reg.feeCategory ?? cat)} onClick={() => void payDemo()}>{busy && <LoaderCircle className="animate-spin" />}<IndianRupee />Pay {rupees(onlineTotal)} online</Button>{live === false && <span className="text-xs text-muted-foreground">Demo payment — no real money is taken.</span>}</div></>}
    {err && <p className="mt-1 text-xs text-destructive">{err}</p>}
  </div>;
}

function CancelItem({ reg, onDone }: { reg: MyRegistration; onDone: (msg: string) => void }) {
  const cancel = useServerFn(cancelMyRegistration);
  if (reg.checkedIn || reg.issued) return null;
  async function run() {
    const keptFee = reg.convenienceFeePaid > 0 ? ` The online convenience fee of ${rupees(reg.convenienceFeePaid)} is not refunded when you cancel. It is refunded only if the event is cancelled.` : "";
    const paidNote = reg.paymentStatus === "paid" ? `\n\nYou have already paid the fee. For a refund, please contact the organizer.${keptFee}` : "";
    if (!window.confirm(`Cancel your registration for "${reg.eventTitle}"? Your entry pass will stop working.${paidNote}`)) return;
    try {
      const res = await cancel({ data: { participantId: reg.participantId } });
      onDone(res.ok ? (res.wasPaid ? "Registration cancelled. Please contact the organizer for your fee refund." : "Your registration has been cancelled.") : res.message);
    } catch { onDone("Your registration could not be cancelled. Please try again."); }
  }
  return <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void run()}><X />Cancel registration</DropdownMenuItem></>;
}
