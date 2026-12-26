import { eventDateRange } from "@/lib/event-dates";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, CalendarDays, Image as ImageIcon, MapPin, PenLine, QrCode, ScanLine, ShieldCheck, Smartphone, Sparkles, Users } from "lucide-react";
import { getPublicPlanLimits, listFeaturedEvents } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSessionEmail } from "@/hooks/use-session";
import summitHero from "@/assets/summit-hero.webp.asset.json";
import summitHeroSmall from "@/assets/summit-hero-small.webp.asset.json";
import { AiShowcase } from "@/components/AiShowcase";
import { FallingPlacards } from "@/components/motion";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [events, limits] = await Promise.all([listFeaturedEvents(), getPublicPlanLimits().catch(() => ({ free: null, payPerEvent: null, pro: null, enterprise: null }))]);
    return { events, limits };
  },
  head: () => ({ meta: [{ title: "CerGeMA — Smart Events, Instant Certificates" }, { name: "description", content: "Run events and give every participant a beautiful, verifiable certificate. Start free, upgrade when you grow." }, { property: "og:title", content: "CerGeMA — Smart Events, Instant Certificates" }, { property: "og:description", content: "Registration, gate entry and verified certificates for colleges, NGOs and organizers. Start free." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, ...(summitHero.url.startsWith("https://") ? [{ property: "og:image", content: summitHero.url }, { name: "twitter:image", content: summitHero.url }] : [])] }),
  component: Index,
  errorComponent: ({ reset }) => {
    const router = useRouter();
    return <div className="min-h-screen pb-20"><PublicHeader/><main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-2xl font-semibold">This page couldn't load</h1><p className="mt-2 text-sm text-muted-foreground">Check your connection and try again.</p><Button className="mt-6" onClick={() => { reset(); void router.invalidate(); }}>Try again</Button></main><MobileBar/></div>;
  },
});


const STEPS = [
  { icon: CalendarDays, title: "Create your event", text: "Add the details, your logo and partners. Share one link for registration." },
  { icon: ScanLine, title: "Welcome people at the gate", text: "Scan each entry pass with any phone — works even with weak internet." },
  { icon: ShieldCheck, title: "Certificates, instantly", text: "Every attendee gets a print-ready certificate anyone can verify online." },
];

const FEATURES = [
  { icon: ImageIcon, title: "Print-ready certificates", text: "Sharp enough to frame, light enough to share on WhatsApp." },
  { icon: Sparkles, title: "English + your language", text: "Names and text in Hindi and other Indian languages, side by side." },
  { icon: QrCode, title: "Real or fake? Scan to check", text: "Each certificate has a QR code that proves it is genuine — for life." },
  { icon: PenLine, title: "Easy certificate designer", text: "Pick a design, drag your logos and signatures into place. Done." },
  { icon: Smartphone, title: "Safe sign-in on mobile & email", text: "Participants confirm with a one-time code. No passwords to forget." },
  { icon: Users, title: "Your team, your roles", text: "Invite coordinators and volunteers to help run each event." },
];

function Index() {
  const { events, limits } = Route.useLoaderData();
  const email = useSessionEmail();

  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><main>
    <section className="relative min-h-[70vh] overflow-hidden bg-foreground text-background">
      <img src={summitHero.url} srcSet={`${summitHeroSmall.url} 800w, ${summitHero.url} 1600w`} sizes="100vw" fetchPriority="high" decoding="async" alt="Students and educators at a conference" className="absolute inset-0 size-full object-cover opacity-55"/>
      <div className="absolute inset-0 bg-hero-scrim"/>
      <div className="relative mx-auto flex min-h-[70vh] max-w-7xl items-end px-4 pb-14 pt-24 md:px-8 md:pb-20"><div className="max-w-3xl">
        <Badge className="mb-5 bg-accent text-accent-foreground hover:bg-accent"><Sparkles/> AI certificate design — ready in minutes</Badge>
        <h1 className="font-display text-4xl font-semibold leading-tight sm:text-6xl md:text-7xl">Smart events. Instant certificates.</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-background/80 md:text-lg">Take registrations, check people in at the gate and let AI design a beautiful certificate for everyone — verifiable anytime, in English and their own language.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">{email ? <Link to="/dashboard">Go to my account <ArrowRight/></Link> : <Link to="/auth">Start free <ArrowRight/></Link>}</Button>
          <Button asChild size="lg" variant="outline" className="border-background/30 bg-background/10 text-background hover:bg-background/20 hover:text-background"><Link to="/download"><QrCode/>Find my certificate</Link></Button>
        </div>
      </div></div>
    </section>

    <section className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <p className="text-sm font-semibold uppercase text-primary">How it works</p>
      <h2 className="mt-2 font-display text-3xl font-semibold">Three simple steps</h2>
      <FallingPlacards items={STEPS} numbered className="mt-6"/>
    </section>

    <AiShowcase/>

    <section className="border-y bg-muted/50"><div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <p className="text-sm font-semibold uppercase text-primary">What you get</p>
      <h2 className="mt-2 font-display text-3xl font-semibold">Everything an event needs, in one place</h2>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{FEATURES.map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Icon/></span>
        <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p></div></div>)}</div>
    </div></section>

    <section className="relative my-14 overflow-hidden bg-placard text-placard-foreground md:my-20">
      <div aria-hidden className="pointer-events-none absolute -top-64 right-0 size-[30rem] translate-x-1/4 rounded-full border border-placard-accent/15 shadow-[0_0_0_2.25rem_var(--placard-ring),0_0_0_4.5rem_var(--placard-ring)]"/>
      <div className="relative mx-auto flex max-w-7xl flex-col items-start gap-8 px-4 py-14 md:flex-row md:items-center md:gap-12 md:px-8 md:py-20">
        <div aria-hidden className="grid size-32 shrink-0 place-items-center rounded-full border border-placard-accent/50 text-placard-accent md:size-36"><div className="-rotate-[8deg] text-center">
          <p className="text-5xl font-semibold leading-none tracking-tighter">{limits.free != null ? limits.free.toLocaleString("en-IN") : "Free"}</p>
          <p className="mt-2 text-[0.65rem] font-medium uppercase tracking-[0.15em]">Certificates</p>
        </div></div>
        <div className="flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-placard-accent">Simple plans for colleges, schools and organizers</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight tracking-tight md:text-4xl">Start completely free{limits.free != null ? ` — ${limits.free.toLocaleString("en-IN")} certificates every month` : ""}.</h2>
          <p className="mt-3 text-sm text-placard-foreground/75">Upgrade only when you grow.</p>
        </div>
        <Button asChild size="lg" className="h-14 shrink-0 bg-placard-foreground px-7 text-placard hover:bg-placard-foreground/90"><Link to="/pricing">See plans & prices <ArrowUpRight/></Link></Button>
      </div>
    </section>

    {events.length > 0 && <section className="border-t bg-muted/30"><div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase text-primary">Live on CerGeMA</p><h2 className="mt-2 font-display text-3xl font-semibold">Featured events</h2></div>
        <Link to="/events" className="text-sm font-medium text-primary">See all events →</Link></div>
      <div className="grid gap-5 lg:grid-cols-2">{events.map((event) => <Link key={event.id} to="/events/$slug" params={{ slug: event.slug }} className="group overflow-hidden rounded-md border bg-card transition hover:-translate-y-1 hover:shadow-xl">
        <div className="aspect-[16/7] overflow-hidden bg-muted"><img loading="lazy" decoding="async" src={event.heroImageUrl ?? summitHeroSmall.url} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(summitHeroSmall.url)) e.currentTarget.src = summitHeroSmall.url; }} className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"/></div>
        <div className="p-5 md:p-6"><div className="flex items-center justify-between gap-3"><div className="flex flex-wrap gap-2"><Badge variant="secondary" className="capitalize">{event.eventType.replace("_", " ")}</Badge>{event.isConcluded && <Badge variant="outline">Concluded · Certificates issued</Badge>}</div><span className="text-xs text-muted-foreground">{event.organizationName}</span></div>
          <h3 className="mt-4 font-display text-2xl font-semibold">{event.title}</h3><p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{event.description.en}</p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span className="flex items-center gap-2"><CalendarDays className="size-4 text-primary"/>{eventDateRange(event.startDate, event.endDate)}</span><span className="flex items-center gap-2"><MapPin className="size-4 text-primary"/>{event.venueName}</span></div></div>
      </Link>)}</div>
    </div></section>}
  </main><MobileBar/></div>;
}
