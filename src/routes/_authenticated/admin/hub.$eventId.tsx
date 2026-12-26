import { ClampTitle } from "@/components/ClampTitle";
import { eventDateRange } from "@/lib/event-dates";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getEventPapers } from "@/lib/abstract.functions";
import { HUB_TABS, useHubSections, type HubTab } from "@/components/HubSideNav";
import { Award, BadgeCheck, CalendarDays, Code2, Copy, Download, ExternalLink, FileText, IndianRupee, LayoutDashboard, LoaderCircle, Lock, MapPin, QrCode, Settings, UsersRound, Wallet } from "lucide-react";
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
    { title: "Event hub | CerGeMA" },
    { name: "description", content: "One place for an event's overview, accounts, participants, gate, certificates and settings." },
    { property: "og:title", content: "Event hub | CerGeMA" },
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
  function download() {
    if (!d) return;
    const blob = new Blob([toCsv(d.rows, (id) => (id ? d.collectors[id] ?? "Staff member" : ""))], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${d.event.slug}-accounts-attendance.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    {q.isLoading ? <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading event…</p>
    : q.isError || !d || !s ? <p role="alert" className="mt-8 text-sm text-destructive">This event could not be opened.</p> : <>
      <header>
        <p className="text-sm font-semibold text-primary">{d.event.organizationName}</p>
        <ClampTitle className="mt-1 font-display text-xl font-semibold sm:text-2xl md:text-3xl">{d.event.title}</ClampTitle>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" />{eventDateRange(d.event.startDate, d.event.endDate)}</span>
          {d.event.venue && !batch && <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{d.event.venue}</span>}
          {batch && <span>{s.registered} {s.registered === 1 ? "name" : "names"} · {s.certificates} issued</span>}
          <span className="rounded-md bg-primary/10 px-2 text-primary">{batch ? "Certificate Lite" : d.event.completed ? "Completed" : d.event.published ? (d.event.registrationOpen ? "Live · registration open" : "Live · registration closed") : "Draft"}</span>
        </p>
      </header>

      <div className="mt-5">
      <nav aria-label="Event sections" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length + tools.length}, minmax(0, 1fr))` }}>
          {[...tabs, ...tools].map((t) => <li key={t.id}>
            <button onClick={() => { setTab(t.id); window.scrollTo({ top: 0 }); }} aria-current={tab === t.id ? "page" : undefined} className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[10px] transition-colors ${tab === t.id ? "font-semibold text-primary" : "text-muted-foreground"}`}>
              <span className={`flex h-7 w-10 items-center justify-center rounded-full ${tab === t.id ? "bg-primary/10" : ""}`}><t.icon className="size-5" /></span><span className="truncate">{t.label}</span>
            </button></li>)}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 [&>section:first-child]:mt-0">
      {tab === "papers" ? <section className="mt-6"><PapersPanel eventId={eventId} onOpenSettings={() => setTab("settings")} /></section> : tab === "settings" ? <section className="mt-6 space-y-6"><EventEditor key={eventId} eventId={eventId} embedded afterPartners={<SignatoryVault eventId={eventId} />} extraSection={batch ? null : <PaperSettingsSection eventId={eventId} />} /></section> : tab === "certificates" ? <section className="mt-6"><CertificateDesigner key={eventId} eventId={eventId} embedded /></section> : tab === "gate" ? <section className="mt-6"><ScanPanel eventId={eventId} embedded /></section> : tab === "participants" ? <section className="mt-6"><RosterPanel eventId={eventId} embedded initialFee={search.fee ?? "all"} /></section> : tab === "overview" ? <Overview d={d} s={s} onAccounts={() => setTab("accounts")} /> : <section className="mt-6 space-y-6">
        {!d.event.isPaid && s.collected === 0 && s.pendingCount === 0 ? <p className="rounded-md border bg-card p-4 text-sm text-muted-foreground">This is a free event — there are no fees to track. You can still download the attendance list below.</p> : <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Stat label="Expected total" value={inr(s.expected)} />
            <button type="button" className="text-left" onClick={() => showPeople("paid")}><Stat label="Collected" value={inr(s.collected)} sub={`${s.paidCount} people · see list →`} /></button>
            <button type="button" className="text-left" onClick={() => showPeople("pending")}><Stat label="Still to collect" value={inr(s.pendingAmount)} sub={`${s.pendingCount} people · see list →`} /></button>
            <button type="button" className="text-left" onClick={() => showPeople("exempt")}><Stat label="Complimentary" value={String(s.exemptCount)} sub="no fee taken · see list →" /></button>
          </div>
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
        {(d.event.isPaid || s.collected > 0) && <PayoutPanel eventId={eventId} />}
        <Button onClick={download}><Download />Download full sheet (Excel / CSV)</Button>
      </section>}
      </div>
      </div>
    </>}
  </main>;
}

type Summary = ReturnType<typeof summarize>;
type Report = Awaited<ReturnType<typeof getEventReport>>;

function Overview({ d, s, onAccounts }: { d: Report; s: Summary; onAccounts: () => void }) {
  const pct = s.registered ? Math.round((s.checkedIn / s.registered) * 100) : 0;
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/events/${d.event.slug}` : "";
  return <section className="mt-5 space-y-4">
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Stat label="Registered" value={String(s.registered)} sub={s.spot ? `${s.spot} at the spot` : undefined} />
      <Stat label="Attended" value={String(s.checkedIn)} sub={`${pct}% turnout${s.online ? ` · ${s.online} online` : ""}`} />
      <Stat label="Certificates issued" value={String(s.certificates)} />
      {d.event.isPaid ? <button onClick={onAccounts} className="text-left"><Stat label="Fee collected" value={inr(s.collected)} sub={`${inr(s.pendingAmount)} still due →`} /></button> : <Stat label="Fee" value="Free event" />}
    </div>
    <QuotaBanner org={{ id: d.event.organizationId, name: d.event.organizationName }} q={d.quota} canManage />
    <Card title="Turnout"><div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div><p className="mt-2 text-sm text-muted-foreground">{s.checkedIn} of {s.registered} people have {s.online ? `attended, ${s.online} of them online` : "come in"}.</p></Card>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Registrations by day">{s.byDay.length === 0 ? <Empty /> : <Columns items={s.byDay.slice(-14).map((b) => ({ label: new Date(b.key).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), value: b.count }))} />}</Card>
      <Card title="Who is coming">{s.byCategory.length === 0 ? <Empty /> : <Bars items={s.byCategory.map((b) => ({ label: b.key, value: b.count, note: String(b.count) }))} />}</Card>
    </div>
    <Card title="Share registration link">
      <div className="flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-md bg-muted px-3 py-2 text-xs">{link}</code>
        <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Copy />{copied ? "Copied" : "Copy"}</Button></div>
    </Card>
    <EmbedCard d={d} />
  </section>;
}

function EmbedCard({ d }: { d: Report }) {
  const [open, setOpen] = useState(false); const [copied, setCopied] = useState(false); const [upgrade, setUpgrade] = useState(false);
  const src = typeof window !== "undefined" ? `${window.location.origin}/embed/events/${d.event.slug}` : "";
  const code = `<iframe src="${src}" width="100%" height="800" style="border:none;max-width:100%;border-radius:8px" title="${d.event.title.replace(/"/g, "&quot;")} - Registration" loading="lazy"></iframe>`;
  return <Card title="Put the registration form on your website">
    {!d.canEmbed ? <div className="space-y-2"><p className="text-sm text-muted-foreground"><Lock className="mr-1 inline size-4" />Show this event's registration form directly on your college website. This is part of the <b>Institutional Pro</b> plan.</p>
      <Button size="sm" onClick={() => setUpgrade(true)}>Upgrade to Pro</Button>
      {upgrade && <UpgradeDialog org={{ id: d.event.organizationId, name: d.event.organizationName, tier: d.event.tier }} onClose={() => setUpgrade(false)} />}</div>
    : !open ? <div className="space-y-2"><p className="text-sm text-muted-foreground">Get a ready code your website team can paste into any page (WordPress, Google Sites or your own site).</p><Button size="sm" variant="outline" onClick={() => setOpen(true)}><Code2 />Get website code</Button></div>
    : <div className="space-y-3"><textarea readOnly value={code} rows={4} className="w-full rounded-md border bg-muted p-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => { void navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Copy />{copied ? "Copied" : "Copy code"}</Button>
        <Button size="sm" variant="outline" asChild><a href={src} target="_blank" rel="noopener noreferrer"><ExternalLink />Preview form</a></Button></div>
      <p className="text-xs text-muted-foreground">How to use: open the page on your website in edit mode, add an "HTML" or "Custom code" block, and paste this code. Registrations will appear here automatically.</p></div>}
  </Card>;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string | undefined }) {
  return <div className="h-full min-w-0 rounded-md border bg-card px-2.5 py-2"><p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="truncate text-base font-semibold leading-tight tabular-nums md:text-xl">{value}</p>{sub && <p className="truncate text-[10px] text-muted-foreground">{sub}</p>}</div>;
}
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-md border bg-card p-3 md:p-4"><h2 className="mb-2 text-sm font-semibold">{title}</h2>{children}</div>;
}
const Empty = () => <p className="text-sm text-muted-foreground">Nothing yet.</p>;
function Bars({ items }: { items: { label: string; value: number; note: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return <ul className="space-y-2">{items.map((i) => <li key={i.label} className="text-sm"><div className="flex justify-between"><span>{i.label}</span><span className="font-medium">{i.note}</span></div><div className="mt-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(i.value / max) * 100}%` }} /></div></li>)}</ul>;
}
function Columns({ items }: { items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return <div className="flex h-40 items-end gap-1">{items.map((i) => <div key={i.label} className="flex flex-1 flex-col items-center gap-1" title={`${i.label}: ${i.value}`}><span className="text-[10px]">{i.value}</span><div className="w-full rounded-t bg-primary" style={{ height: `${(i.value / max) * 110}px` }} /><span className="text-[9px] text-muted-foreground">{i.label}</span></div>)}</div>;
}
