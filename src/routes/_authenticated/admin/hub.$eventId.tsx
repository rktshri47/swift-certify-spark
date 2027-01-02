import { ClampTitle } from "@/components/ClampTitle";
import { eventDateRange, isEventOver } from "@/lib/event-dates";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { EventChecklist } from "@/components/EventChecklist";
import { checklist, type ChecklistStep } from "@/lib/event-checklist";
import { getEventPapers } from "@/lib/abstract.functions";
import { HUB_TABS, useHubSections, type HubTab } from "@/components/HubSideNav";
import { ArrowSquareOut, CalendarDots, CaretRight, Certificate, Code, Copy, CurrencyInr, DownloadSimple, Lock, MapPin, PencilSimple, Ticket, UsersThree } from "@phosphor-icons/react";
import { LiveIcon } from "@/components/LiveIcon";
import { PageEnter, PanelSkeleton } from "@/components/PageEnter";
import { StatTile } from "@/components/StatTile";
import { TrendPanel } from "@/components/TrendPanel";
import { eventTrend } from "@/lib/org-trend";
import { Button } from "@/components/ui/button";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { QuotaBanner } from "@/components/QuotaBanner";
import { getEventReport } from "@/lib/staff-data.functions";
import { summarize, toCsv } from "@/lib/event-report";
import { hubTabAllowed } from "@/lib/event-kind";
import { FEE_FILTERS, type FeeFilter } from "@/lib/roster-fee";
import { lazyPanel } from "@/components/lazy-panel";

// Heavy tools load only when their tab opens, so the hub itself opens light.
const PayoutPanel = lazyPanel(() => import("@/components/PayoutPanel").then((m) => m.PayoutPanel));
const RosterPanel = lazyPanel(() => import("@/components/RosterPanel").then((m) => m.RosterPanel));
const ScanPanel = lazyPanel(() => import("@/components/ScanPanel").then((m) => m.ScanPanel));
const CertificateDesigner = lazyPanel(() => import("@/components/CertificateDesigner").then((m) => m.CertificateDesigner));
const EventEditor = lazyPanel(() => import("@/components/EventEditor").then((m) => m.EventEditor));
const SignatoryVault = lazyPanel(() => import("@/components/SignatoryVault").then((m) => m.SignatoryVault));
const PapersPanel = lazyPanel(() => import("@/components/PapersPanel").then((m) => m.PapersPanel));
const PaperSettingsSection = lazyPanel(() => import("@/components/PapersPanel").then((m) => m.PaperSettingsSection));
const HUB_TOOLS = [RosterPanel, CertificateDesigner, EventEditor, SignatoryVault, PapersPanel, ScanPanel, PayoutPanel];

export const Route = createFileRoute("/_authenticated/admin/hub/$eventId")({
  head: () => ({ meta: [
    { title: "Event hub | Utsara" },
    { name: "description", content: "One place for an event's overview, accounts, participants, gate, certificates and settings." },
    { property: "og:title", content: "Event hub | Utsara" },
    { property: "og:description", content: "Everything about one event in one place." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (search: Record<string, unknown>): { tab?: HubTab; fee?: FeeFilter } => {
    const out: { tab?: HubTab; fee?: FeeFilter } = {};
    if (HUB_TABS.includes(search["tab"] as HubTab) && search["tab"] !== "overview") out.tab = search["tab"] as HubTab;
    if (out.tab === "participants" && FEE_FILTERS.includes(search["fee"] as FeeFilter) && search["fee"] !== "all") out.fee = search["fee"] as FeeFilter;
    return out;
  },
  component: Hub,
});

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI at counter", offline: "Marked paid by organizer", online: "Online" };

function Hub() {
  const { eventId } = Route.useParams();
  // Once the hub is on screen and the device is idle, fetch the tools quietly so tabs open at once.
  useEffect(() => {
    const t = window.setTimeout(() => HUB_TOOLS.forEach((tool) => tool.warm()), 2500);
    return () => window.clearTimeout(t);
  }, []);
  const search = Route.useSearch();
  const showPeople = (fee: FeeFilter) => void navigate({ search: { tab: "participants", fee }, replace: false });
  const navigate = useNavigate({ from: Route.fullPath });
  const setTab = (t: HubTab) => void navigate({ search: t === "overview" ? {} : { tab: t }, replace: true });
  const { q, papersQ, d, s, showPapers, showAccounts, tabs, tools, batch, home } = useHubSections(eventId);
  const tab: HubTab = search.tab && hubTabAllowed(batch, search.tab) ? search.tab : home;
  useEffect(() => { try { window.localStorage.setItem("cergema-last-event", eventId); } catch { /* storage unavailable */ } }, [eventId]);
  useEffect(() => { if ((tab === "papers" && papersQ.data && !showPapers) || (tab === "accounts" && d && !showAccounts)) setTab("overview"); }, [tab, showPapers, showAccounts, papersQ.data, d]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Go to publish setting" opens that card; an ordinary visit to Settings starts at the top.
  const [openAt, setOpenAt] = useState<"status" | "program" | "details" | undefined>();
  useEffect(() => { if (tab !== "settings") setOpenAt(undefined); }, [tab]);
  const next = d ? checklist(d.setup, { certificateOnly: batch, published: d.event.published, over: d.event.completed || isEventOver(d.event.startDate, d.event.endDate), virtual: d.virtual, canInvite: d.canInvite }) : [];
  function openStep(step: ChecklistStep) {
    if (step === "staff") return void navigate({ to: "/admin/team" });
    if (step === "share") return document.getElementById("share-link")?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (step === "names") return setTab("participants");
    if (step === "design") return setTab("certificates");
    setOpenAt(step === "publish" ? "status" : step); setTab("settings");
  }
  function download() {
    if (!d) return;
    const blob = new Blob([toCsv(d.rows, (id) => (id ? d.collectors[id] ?? "Staff member" : ""))], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${d.event.slug}-accounts-attendance.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  return <main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    {q.isLoading ? <PanelSkeleton/>
    : q.isError || !d || !s ? <p role="alert" className="mt-8 text-sm text-destructive">This event could not be opened.</p> : <>
      <header>
        {/* Edit sits beside the small line, not the title, so a long event name keeps its full width on phones. */}
        <div className="grid min-h-8 grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"><span className="font-medium">{d.event.organizationName}</span><CaretRight className="size-3.5" /><span className="font-medium text-foreground">{[...tabs, ...tools].find((t) => t.id === tab)?.label}</span></p>
          {tab !== "settings" && <Button size="sm" variant="outline" aria-label="Edit event" onClick={() => { setTab("settings"); window.scrollTo({ top: 0 }); }}><PencilSimple />Edit</Button>}
        </div>
        <ClampTitle className="mt-2 font-display text-2xl font-semibold leading-[1.1] md:text-4xl">{d.event.title}</ClampTitle>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1"><CalendarDots weight="duotone" className="size-4" />{eventDateRange(d.event.startDate, d.event.endDate)}</span>
          {d.event.venue && !batch && <span className="inline-flex items-center gap-1"><MapPin weight="duotone" className="size-4" />{d.event.venue}</span>}
          {batch && <span>{s.registered} {s.registered === 1 ? "name" : "names"} · {s.certificates} issued</span>}
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{batch ? "Certificate Lite" : d.event.completed ? "Completed" : d.event.published ? (isEventOver(d.event.startDate, d.event.endDate) ? "Event over · registration closed" : d.event.registrationOpen ? "Live · registration open" : "Live · registration closed") : "Draft"}</span>
        </p>
      </header>

      <div className="mt-5">
      <nav aria-label="Event sections" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length + tools.length}, minmax(0, 1fr))` }}>
          {[...tabs, ...tools].map((t) => <li key={t.id}>
            <button onClick={() => { setTab(t.id); window.scrollTo({ top: 0 }); }} aria-current={tab === t.id ? "page" : undefined} className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[10px] transition-colors ${tab === t.id ? "font-semibold text-primary" : "text-muted-foreground"}`}>
              <span className={`flex h-7 w-10 items-center justify-center rounded-full ${tab === t.id ? "bg-primary/10" : ""}`}><LiveIcon icon={t.icon}/></span><span className="truncate">{t.label}</span>
            </button></li>)}
        </ul>
      </nav>
      <PageEnter on={tab} lift className="min-w-0 flex-1 [&>section:first-child]:mt-0">
      {tab === "papers" ? <section className="mt-6"><PapersPanel eventId={eventId} onOpenSettings={() => setTab("settings")} /></section> : tab === "settings" ? <section className="mt-6 space-y-6"><EventEditor key={eventId} eventId={eventId} embedded openAt={openAt} afterPartners={<SignatoryVault eventId={eventId} />} extraSection={batch ? null : <PaperSettingsSection eventId={eventId} />} /></section> : tab === "certificates" ? <section className="mt-6"><CertificateDesigner key={eventId} eventId={eventId} embedded /></section> : tab === "gate" ? <section className="mt-6"><ScanPanel eventId={eventId} embedded /></section> : tab === "participants" ? <section className="mt-6 space-y-4">{batch && <EventChecklist steps={next.filter((step) => step.id !== "names")} onOpen={openStep} />}<RosterPanel eventId={eventId} embedded initialFee={search.fee ?? "all"} /></section> : tab === "overview" ? <Overview d={d} s={s} onAccounts={() => setTab("accounts")} onPublish={() => openStep("publish")} checklist={<EventChecklist steps={next} onOpen={openStep} />} /> : <section className="mt-6 space-y-6">
        {!d.event.isPaid && s.collected + d.cancelledCollected === 0 && s.pendingCount === 0 ? <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">This is a free event — there are no fees to track. You can still download the attendance list below.</p> : <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Stat label="Expected total" value={inr(s.expected + d.cancelledCollected)} />
            <button type="button" className="text-left" onClick={() => showPeople("paid")}><Stat label="Collected" value={inr(s.collected + d.cancelledCollected)} sub={`${s.paidCount} active · ${d.cancelledCount} cancelled`} /></button>
            <button type="button" className="text-left" onClick={() => showPeople("pending")}><Stat label="Still to collect" value={inr(s.pendingAmount)} sub={`${s.pendingCount} people · see list →`} /></button>
            <button type="button" className="text-left" onClick={() => showPeople("exempt")}><Stat label="Complimentary" value={String(s.exemptCount)} sub="no fee taken · see list →" /></button>
          </div>
          {d.cancelledCount > 0 && <p className="text-xs text-muted-foreground">Collected includes {inr(d.cancelledCollected)} from cancelled registrations. Their payment details are in Refund due below; the category and staff breakdowns show active registrations only.</p>}
          <Card title="How the money came in">
            {s.byMode.length === 0 ? <Empty /> : <Bars items={s.byMode.map((b) => ({ label: MODE[b.key] ?? b.key, value: b.amount, note: `${inr(b.amount)} · ${b.count}` }))} />}
          </Card>
          <Card title="Category-wise fees">
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="py-2">Category</th><th>People</th><th>Paid</th><th>Pending</th><th>Complimentary</th><th className="text-right">Collected</th><th className="text-right">Due</th></tr></thead>
              <tbody className="divide-y">{s.categoryStatus.map((c) => <tr key={c.key}><td className="py-2 font-medium">{c.key}</td><td>{c.total}</td><td>{c.paid}</td><td>{c.pending}</td><td>{c.exempt}</td><td className="text-right">{inr(c.collected)}</td><td className="text-right">{inr(c.due)}</td></tr>)}</tbody></table></div>
          </Card>
          <Card title="Counter collection by staff">
            {s.byCollector.length === 0 ? <Empty /> : <ul className="divide-y text-sm">{s.byCollector.map((c) => <li key={c.key} className="flex justify-between py-2"><span className="break-all">{d.collectors[c.key] ?? "Staff member"}</span><span className="font-semibold">{inr(c.amount)} <span className="font-normal text-muted-foreground">· {c.count}</span></span></li>)}</ul>}
          </Card>
        </>}
        {(d.event.isPaid || s.collected + d.cancelledCollected > 0) && <PayoutPanel eventId={eventId} />}
        <Button onClick={download}><DownloadSimple />Download full sheet (Excel / CSV)</Button>
      </section>}
      </PageEnter>
      </div>
    </>}
  </main>;
}

type Summary = ReturnType<typeof summarize>;
type Report = Awaited<ReturnType<typeof getEventReport>>;

function Overview({ d, s, onAccounts, onPublish, checklist }: { d: Report; s: Summary; onAccounts: () => void; onPublish: () => void; checklist: ReactNode }) {
  const pct = s.registered ? Math.round((s.checkedIn / s.registered) * 100) : 0;
  const trend = useMemo(() => eventTrend(d.rows), [d.rows]);
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/events/${d.event.slug}` : "";
  return <section className="mt-5 space-y-4">
    {checklist}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile icon={UsersThree} tint="rose" label="Registered" value={s.registered.toLocaleString("en-IN")} sub={s.spot ? `${s.spot} at the spot` : undefined} />
      <StatTile icon={Ticket} tint="blue" label="Attended" value={s.checkedIn.toLocaleString("en-IN")} sub={`${pct}% turnout${s.online ? ` · ${s.online} online` : ""}`} />
      <StatTile icon={Certificate} tint="orange" label="Certificates issued" value={s.certificates.toLocaleString("en-IN")} />
      {d.event.isPaid ? <button onClick={onAccounts} className="rounded-2xl text-left"><StatTile icon={CurrencyInr} tint="violet" label="Fee collected" value={inr(s.collected + d.cancelledCollected)} sub={`${inr(s.pendingAmount)} still due →`} /></button> : <StatTile icon={CurrencyInr} tint="violet" label="Fee" value="Free event" />}
    </div>
    <TrendPanel points={trend} money={d.event.isPaid || s.collected > 0} />
    <QuotaBanner org={{ id: d.event.organizationId, name: d.event.organizationName }} q={d.quota} canManage />
    <Card title="Turnout"><div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div><p className="mt-2 text-sm text-muted-foreground">{s.checkedIn} of {s.registered} people have {s.online ? `attended, ${s.online} of them online` : "come in"}.</p></Card>
    <Card title="Who is coming">{s.byCategory.length === 0 ? <Empty /> : <Bars items={s.byCategory.map((b) => ({ label: b.key, value: b.count, note: String(b.count) }))} />}</Card>
    <Card title="Share registration link">
      <div id="share-link" className="flex flex-wrap items-center gap-2"><code className={`min-w-0 flex-1 break-all rounded-md bg-muted px-3 py-2 text-xs ${d.event.published ? "" : "select-none opacity-50"}`}>{link}</code>
        <Button size="sm" variant="outline" disabled={!d.event.published} onClick={() => { void navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Copy />{copied ? "Copied" : "Copy"}</Button></div>
      {!d.event.published && <AfterPublish onPublish={onPublish} />}
    </Card>
    <EmbedCard d={d} onPublish={onPublish} />
  </section>;
}

/** Shown wherever a public link is on screen but the page behind it is not open yet. */
function AfterPublish({ onPublish }: { onPublish: () => void }) {
  return <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground"><p className="min-w-0 flex-1">Works after you publish.</p><Button size="sm" onClick={onPublish}>Go to publish setting</Button></div>;
}

function EmbedCard({ d, onPublish }: { d: Report; onPublish: () => void }) {
  const [open, setOpen] = useState(false); const [copied, setCopied] = useState(false); const [upgrade, setUpgrade] = useState(false);
  const src = typeof window !== "undefined" ? `${window.location.origin}/embed/events/${d.event.slug}` : "";
  const code = `<iframe src="${src}" width="100%" height="800" style="border:none;max-width:100%;border-radius:8px" title="${d.event.title.replace(/"/g, "&quot;")} - Registration" loading="lazy"></iframe>`;
  return <Card title="Put the registration form on your website">
    {!d.canEmbed ? <div className="space-y-2"><p className="text-sm text-muted-foreground"><Lock className="mr-1 inline size-4" />Show this event's registration form directly on your college website. This is part of the <b>Institutional Pro</b> plan.</p>
      <Button size="sm" onClick={() => setUpgrade(true)}>Upgrade to Pro</Button>
      {upgrade && <UpgradeDialog org={{ id: d.event.organizationId, name: d.event.organizationName, tier: d.event.tier }} onClose={() => setUpgrade(false)} />}</div>
    : !d.event.published ? <div><p className="text-sm text-muted-foreground">Get a ready code your website team can paste into any page (WordPress, Google Sites or your own site).</p><Button size="sm" variant="outline" className="mt-2" disabled><Code />Get website code</Button><AfterPublish onPublish={onPublish} /></div>
    : !open ? <div className="space-y-2"><p className="text-sm text-muted-foreground">Get a ready code your website team can paste into any page (WordPress, Google Sites or your own site).</p><Button size="sm" variant="outline" onClick={() => setOpen(true)}><Code />Get website code</Button></div>
    : <div className="space-y-3"><textarea readOnly value={code} rows={4} className="w-full rounded-md border bg-muted p-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => { void navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Copy />{copied ? "Copied" : "Copy code"}</Button>
        <Button size="sm" variant="outline" asChild><a href={src} target="_blank" rel="noopener noreferrer"><ArrowSquareOut />Preview form</a></Button></div>
      <p className="text-xs text-muted-foreground">How to use: open the page on your website in edit mode, add an "HTML" or "Custom code" block, and paste this code. Registrations will appear here automatically.</p></div>}
  </Card>;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string | undefined }) {
  return <div className="h-full min-w-0 rounded-2xl border bg-card p-4"><p className="truncate text-sm text-muted-foreground">{label}</p><p className="truncate mt-1 font-display text-xl font-semibold md:text-2xl">{value}</p>{sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}</div>;
}
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-2xl border bg-card p-4 md:p-6"><h2 className="mb-3 text-base font-semibold">{title}</h2>{children}</div>;
}
const Empty = () => <p className="text-sm text-muted-foreground">Nothing yet.</p>;
function Bars({ items }: { items: { label: string; value: number; note: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return <ul className="space-y-2">{items.map((i) => <li key={i.label} className="text-sm"><div className="flex justify-between"><span>{i.label}</span><span className="font-medium">{i.note}</span></div><div className="mt-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(i.value / max) * 100}%` }} /></div></li>)}</ul>;
}
