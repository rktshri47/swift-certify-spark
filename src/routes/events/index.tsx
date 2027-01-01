import { coverStyle } from "@/lib/picture-fit";
import { eventDateRange, isEventOver } from "@/lib/event-dates";
import { Await, createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Globe, IndianRupee, MapPin, Search, SlidersHorizontal, Users, Wifi, X } from "@/components/icons";
import type { PublicEvent } from "@/lib/cergema.types";
import { listPublicEvents } from "@/lib/cergema.functions";
import { EVENT_SEARCH_ID, PublicHeader } from "@/components/PublicHeader";
import { PageHero } from "@/components/PageHero";
import { SiteFooter } from "@/components/home/SiteFooter";
import { Rise } from "@/components/motion";
import { MobileBar } from "@/components/MobileBar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import summitHeroSmall from "@/assets/summit-hero-small.webp.asset.json";

export const Route = createFileRoute("/events/")({
  // Not awaited: the page opens at once and the list follows.
  loader: () => ({ events: listPublicEvents() }),
  head: () => ({ meta: [{ title: "All events — Utsara" }, { name: "description", content: "Browse seminars, workshops and fests running on Utsara and register in one click." }, { property: "og:title", content: "All events — Utsara" }, { property: "og:description", content: "Find an event and register in one click." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://utsara.com/events" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://utsara.com/events" }] }),
  component: EventsPage,
});

const PAGE = 12;

type Mode = PublicEvent["eventType"];
type Fee = "free" | "paid";
type Status = "open" | "upcoming" | "live" | "done";
type When = "any" | "today" | "week" | "month" | "range";
type Filters = { q: string; modes: Mode[]; fees: Fee[]; statuses: Status[]; when: When; from: string; to: string; sort: "soon" | "late" };
const NONE: Filters = { q: "", modes: [], fees: [], statuses: [], when: "any", from: "", to: "", sort: "soon" };

const MODE_LABEL: Record<Mode, string> = { virtual: "Online", in_person: "In person", hybrid: "Hybrid" };
const MODE_ICON: Record<Mode, typeof Globe> = { virtual: Wifi, in_person: Users, hybrid: Globe };

const day = (d: string) => new Date(d).getTime();
function statusOf(e: PublicEvent, now: number): Status {
  if (e.completed || isEventOver(e.startDate, e.endDate, now)) return "done";
  if (day(e.startDate) <= now) return "live";
  return "upcoming";
}
function feeText(e: PublicEvent) {
  if (!e.fee.isPaid) return "Free";
  if (e.fee.flatFee > 0) return `₹${e.fee.flatFee.toLocaleString("en-IN")}`;
  const t = e.fee.tiers.map((x) => x.fee).filter((n) => n > 0);
  return t.length ? `from ₹${Math.min(...t).toLocaleString("en-IN")}` : "Paid";
}
function inWhen(e: PublicEvent, f: Filters, now: number) {
  if (f.when === "any") return true;
  const s = day(e.startDate), en = day(e.endDate);
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const start = d0.getTime(), dayMs = 86400000;
  const [lo, hi] = f.when === "today" ? [start, start + dayMs] : f.when === "week" ? [start, start + 7 * dayMs] : f.when === "month" ? [start, start + 30 * dayMs]
    : [f.from ? day(f.from) : -Infinity, f.to ? day(f.to) + dayMs : Infinity];
  return s < hi && en >= lo; // the event overlaps the chosen window
}

function toggle<T>(list: T[], v: T) { return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]; }

function Pill({ on, onClick, children, count }: { on: boolean; onClick: () => void; children: React.ReactNode; count?: number }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition active:scale-95 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60"}`}>
    {children}{count != null && <span className={`text-xs ${on ? "opacity-80" : "text-muted-foreground"}`}>{count}</span>}
  </button>;
}
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <fieldset className="border-t pt-4 first:border-0 first:pt-0"><legend className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{title}</legend><div className="flex flex-wrap gap-2">{children}</div></fieldset>;
}

function EventsPage() {
  const { events } = Route.useLoaderData();
  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><PageHero title="All" accent="events">Filter by how it happens, what it costs, and when.</PageHero><Await promise={events} fallback={<EventsSkeleton/>}>{(list) => <EventList events={list}/>}</Await><div className="px-2 md:pb-2"><SiteFooter/></div><MobileBar/></div>;
}

function EventsSkeleton() {
  const block = "animate-pulse rounded-2xl border bg-card motion-reduce:animate-none";
  return <main role="status" aria-label="Loading events" className="mx-auto max-w-7xl px-4 py-10 md:px-8"><div className="mt-6 h-11 max-w-md animate-pulse rounded-full border bg-card motion-reduce:animate-none"/><div className="mt-6 grid gap-8 lg:grid-cols-[280px_1fr]"><div className={`hidden h-96 lg:block ${block}`}/><div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className={`h-80 ${block}`}/>)}</div></div></main>;
}

function EventList({ events }: { events: PublicEvent[] }) {
  // The search icon in the header leads here; the list arrives after the page, so the box is focused once it exists.
  const searchBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (window.location.hash === `#${EVENT_SEARCH_ID}`) searchBox.current?.focus(); }, []);
  const [f, setF] = useState<Filters>(NONE);
  const [shown, setShown] = useState(PAGE);
  const [panel, setPanel] = useState(false);
  const set = (patch: Partial<Filters>) => { setF((c) => ({ ...c, ...patch })); setShown(PAGE); };
  const now = useMemo(() => Date.now(), []);

  const list = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    const out = events.filter((e) =>
      (!s || `${e.title} ${e.organizationName} ${e.venueName ?? ""}`.toLowerCase().includes(s)) &&
      (!f.modes.length || f.modes.includes(e.eventType)) &&
      (!f.fees.length || f.fees.includes(e.fee.isPaid ? "paid" : "free")) &&
      (!f.statuses.length || f.statuses.some((st) => st === "open" ? e.registrationOpen && statusOf(e, now) !== "done" : statusOf(e, now) === st)) &&
      inWhen(e, f, now));
    return out.sort((a, b) => f.sort === "soon" ? day(a.startDate) - day(b.startDate) : day(b.startDate) - day(a.startDate));
  }, [events, f, now]);

  const count = (fn: (e: PublicEvent) => boolean) => events.filter(fn).length;
  const chips: { label: string; clear: () => void }[] = [
    ...f.modes.map((m) => ({ label: MODE_LABEL[m], clear: () => set({ modes: f.modes.filter((x) => x !== m) }) })),
    ...f.fees.map((x) => ({ label: x === "free" ? "Free" : "Paid", clear: () => set({ fees: f.fees.filter((y) => y !== x) }) })),
    ...f.statuses.map((x) => ({ label: { open: "Registration open", upcoming: "Upcoming", live: "Happening now", done: "Completed" }[x], clear: () => set({ statuses: f.statuses.filter((y) => y !== x) }) })),
    ...(f.when !== "any" ? [{ label: { today: "Today", week: "Next 7 days", month: "Next 30 days", range: `${f.from || "…"} → ${f.to || "…"}`, any: "" }[f.when], clear: () => set({ when: "any", from: "", to: "" }) }] : []),
  ];

  const filters = <div className="space-y-4">
    <Group title="How is it happening?">{(Object.keys(MODE_LABEL) as Mode[]).map((m) => { const I = MODE_ICON[m]; return <Pill key={m} on={f.modes.includes(m)} onClick={() => set({ modes: toggle(f.modes, m) })} count={count((e) => e.eventType === m)}><I className="size-3.5"/>{MODE_LABEL[m]}</Pill>; })}</Group>
    <Group title="Registration fee"><Pill on={f.fees.includes("free")} onClick={() => set({ fees: toggle(f.fees, "free") })} count={count((e) => !e.fee.isPaid)}>Free</Pill><Pill on={f.fees.includes("paid")} onClick={() => set({ fees: toggle(f.fees, "paid") })} count={count((e) => e.fee.isPaid)}><IndianRupee className="size-3.5"/>Paid</Pill></Group>
    <Group title="Status">{([["open", "Registration open"], ["upcoming", "Upcoming"], ["live", "Happening now"], ["done", "Completed"]] as const).map(([k, label]) =>
      <Pill key={k} on={f.statuses.includes(k)} onClick={() => set({ statuses: toggle(f.statuses, k) })} count={count((e) => k === "open" ? e.registrationOpen && statusOf(e, now) !== "done" : statusOf(e, now) === k)}>{label}</Pill>)}</Group>
    <Group title="When">{([["any", "Any date"], ["today", "Today"], ["week", "Next 7 days"], ["month", "Next 30 days"], ["range", "Pick dates"]] as const).map(([k, label]) =>
      <Pill key={k} on={f.when === k} onClick={() => set({ when: k })}>{label}</Pill>)}
      {f.when === "range" && <div className="flex w-full items-center gap-2 pt-1 text-sm"><Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label="From date"/><span>to</span><Input type="date" value={f.to} min={f.from} onChange={(e) => set({ to: e.target.value })} aria-label="To date"/></div>}</Group>
  </div>;

  return <main className="mx-auto max-w-7xl px-4 py-10 md:px-8">
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <div className="relative min-w-0 max-w-md flex-1 max-sm:max-w-none max-sm:basis-full"><Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input ref={searchBox} id={EVENT_SEARCH_ID} aria-label="Search events" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search by event, institution or place" className="h-11 rounded-full bg-card pl-10"/></div>
      <button type="button" onClick={() => setPanel((v) => !v)} aria-expanded={panel} className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 text-sm font-medium hover:bg-muted lg:hidden"><SlidersHorizontal className="size-4"/>Filters{chips.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{chips.length}</span>}</button>
      <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">Sort<select value={f.sort} onChange={(e) => set({ sort: e.target.value as Filters["sort"] })} className="h-11 rounded-full border bg-card px-4 text-foreground"><option value="soon">Soonest first</option><option value="late">Latest first</option></select></label>
    </div>
    {panel && <div className="mt-4 rounded-2xl border bg-card p-4 lg:hidden">{filters}</div>}
    <div className="mt-6 grid gap-8 lg:grid-cols-[280px_1fr]">
      <aside className="hidden lg:block"><div className="sticky top-24 rounded-2xl border bg-card p-5">{filters}</div></aside>
      <section>
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          <span className="text-sm text-muted-foreground">{list.length} {list.length === 1 ? "event" : "events"}</span>
          {chips.map((c) => <button key={c.label} type="button" onClick={c.clear} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/20">{c.label}<X className="size-3"/></button>)}
          {(chips.length > 0 || f.q) && <button type="button" onClick={() => { setF(NONE); setShown(PAGE); }} className="text-xs font-medium text-muted-foreground underline">Clear all</button>}
        </div>
        {list.length === 0 ? <p className="mt-10 text-muted-foreground">No events match these filters. Try removing one.</p> :
        <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.slice(0, shown).map((event) => { const st = statusOf(event, now), M = MODE_ICON[event.eventType]; return <Rise key={event.id} className="h-full"><Link to="/events/$slug" params={{ slug: event.slug }} className="group block h-full overflow-hidden rounded-2xl border bg-card transition hover:-translate-y-1 hover:shadow-xl">
          <div className="relative aspect-[16/8] overflow-hidden bg-muted"><img loading="lazy" src={event.heroImageUrl ?? summitHeroSmall.url} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(summitHeroSmall.url)) e.currentTarget.src = summitHeroSmall.url; }} style={event.heroImageUrl ? coverStyle(event.content.cover_fit) : undefined} className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"/>
            <span className="absolute left-3 top-3 rounded-full bg-background/90 px-2.5 py-1 text-xs font-semibold">{feeText(event)}</span></div>
          <div className="p-5"><div className="flex flex-wrap items-center gap-2"><Badge variant="secondary"><M className="size-3"/>{MODE_LABEL[event.eventType]}</Badge>
            {st === "done" ? <Badge variant="outline">Completed</Badge> : st === "live" ? <Badge className="bg-ember text-ember-foreground">Happening now</Badge> : event.registrationOpen && <Badge variant="outline" className="border-primary text-primary">Registration open</Badge>}</div>
            <p className="mt-2 truncate text-xs text-muted-foreground">{event.organizationName}</p>
            <h2 className="mt-1 font-display text-xl font-semibold">{event.title}</h2>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm"><span className="flex items-center gap-2"><CalendarDays className="size-4 text-primary"/>{eventDateRange(event.startDate, event.endDate)}</span>{event.venueName && <span className="flex items-center gap-2"><MapPin className="size-4 text-primary"/>{event.venueName}</span>}</div></div>
        </Link></Rise>; })}</div>}
        {shown < list.length && <div className="mt-8 text-center"><button className="rounded-full border bg-card px-6 py-2.5 text-sm font-medium hover:bg-muted" onClick={() => setShown((n) => n + PAGE)}>Show more</button></div>}
      </section>
    </div>
  </main>;
}
