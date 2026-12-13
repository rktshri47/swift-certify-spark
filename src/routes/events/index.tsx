import { eventDateRange } from "@/lib/event-dates";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarDays, MapPin, Search } from "lucide-react";
import { listPublicEvents } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import summitHeroSmall from "@/assets/summit-hero-small.webp.asset.json";

export const Route = createFileRoute("/events/")({
  loader: () => listPublicEvents(),
  head: () => ({ meta: [{ title: "All events — CerGeMA" }, { name: "description", content: "Browse seminars, workshops and fests running on CerGeMA and register in one click." }, { property: "og:title", content: "All events — CerGeMA" }, { property: "og:description", content: "Find an event and register in one click." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://cergema.mangalhands.com/events" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://cergema.mangalhands.com/events" }] }),
  component: EventsPage,
});

const PAGE = 12;

function EventsPage() {
  const events = Route.useLoaderData();
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return s ? events.filter((e) => `${e.title} ${e.organizationName} ${e.venueName}`.toLowerCase().includes(s)) : events; }, [events, q]);
  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
    <h1 className="font-display text-3xl font-semibold">All events</h1>
    <div className="relative mt-6 max-w-md"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder="Search by event, institution or place" className="pl-9"/></div>
    {list.length === 0 ? <p className="mt-10 text-muted-foreground">No events found.</p> :
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.slice(0, shown).map((event) => <Link key={event.id} to="/events/$slug" params={{ slug: event.slug }} className="group overflow-hidden rounded-md border bg-card transition hover:-translate-y-1 hover:shadow-xl">
      <div className="aspect-[16/8] overflow-hidden bg-muted"><img loading="lazy" src={event.heroImageUrl ?? summitHeroSmall.url} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(summitHeroSmall.url)) e.currentTarget.src = summitHeroSmall.url; }} className="size-full object-cover"/></div>
      <div className="p-5"><div className="flex items-center justify-between gap-3"><Badge variant="secondary" className="capitalize">{event.eventType.replace("_", " ")}</Badge><span className="truncate text-xs text-muted-foreground">{event.organizationName}</span></div>
        <h2 className="mt-3 font-display text-xl font-semibold">{event.title}</h2>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm"><span className="flex items-center gap-2"><CalendarDays className="size-4 text-primary"/>{eventDateRange(event.startDate, event.endDate)}</span><span className="flex items-center gap-2"><MapPin className="size-4 text-primary"/>{event.venueName}</span></div></div>
    </Link>)}</div>}
    {shown < list.length && <div className="mt-8 text-center"><button className="rounded-md border px-5 py-2 text-sm font-medium hover:bg-muted" onClick={() => setShown((n) => n + PAGE)}>Show more</button></div>}
  </main><MobileBar/></div>;
}
