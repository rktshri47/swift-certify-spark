import { eventDateRange } from "@/lib/event-dates";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, CalendarDays, Image as ImageIcon, Languages, MapPin, PenLine, QrCode, ScanLine, ShieldCheck, Smartphone, Users, Wallet } from "lucide-react";
import { getPublicPlanLimits, listFeaturedEvents } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { useSessionEmail } from "@/hooks/use-session";
import summitHero from "@/assets/summit-hero.webp.asset.json";
import summitHeroSmall from "@/assets/summit-hero-small.webp.asset.json";
import { AiShowcase } from "@/components/AiShowcase";
import { HeroDemo } from "@/components/HeroDemo";
import { FallingPlacards, OfferingsRibbon } from "@/components/motion";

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
  { icon: Languages, title: "English + your language", text: "Names and text in Hindi and other Indian languages, side by side." },
  { icon: QrCode, title: "Real or fake? Scan to check", text: "Each certificate has a QR code that proves it is genuine — for life." },
  { icon: PenLine, title: "Easy certificate designer", text: "Pick a design, drag your logos and signatures into place. Done." },
  { icon: ScanLine, title: "Gate entry on any phone", text: "Scan entry passes at the door, even with weak internet." },
  { icon: Wallet, title: "Registration & fee collection", text: "Free or paid events, all from one shareable link." },
  { icon: Smartphone, title: "Safe sign-in on mobile & email", text: "Participants confirm with a one-time code. No passwords to forget." },
  { icon: Users, title: "Your team, your roles", text: "Invite coordinators and volunteers to help run each event." },
];

const RIBBON = ["Print-ready certificates", "1-Click souvenir book", "English + Hindi, side by side", "QR verification for life", "Gate entry on any phone", "Registration & fee collection", "Papers & abstracts", "Your team, your roles"];

function Index() {
  const { events, limits } = Route.useLoaderData();
  const email = useSessionEmail();

  return <div className="home-skin min-h-screen bg-background pb-20 text-foreground md:pb-0"><PublicHeader/><main>
    <section className="mx-auto grid max-w-7xl gap-12 px-4 py-14 md:px-8 md:py-20 lg:grid-cols-2 lg:items-center lg:gap-16">
      <div>
        <h1 className="text-5xl font-bold leading-none tracking-[-0.055em] sm:text-6xl xl:text-7xl">Smart events. <span className="text-primary">Instant certificates.</span></h1>
        <p className="mt-7 max-w-xl text-base leading-7 text-muted-foreground md:text-lg md:leading-8">Take registrations, check people in at the gate and let AI design a beautiful certificate for everyone — verifiable anytime, in English and their own language.</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-14 bg-foreground px-7 text-background hover:bg-foreground/90">{email ? <Link to="/dashboard">Go to my account <ArrowRight/></Link> : <Link to="/auth">Start free <ArrowRight/></Link>}</Button>
          <Button asChild size="lg" variant="outline" className="h-14 border-foreground/25 bg-transparent px-7"><Link to="/download"><QrCode/>Find my certificate</Link></Button>
        </div>
      </div>
      <HeroDemo/>
    </section>

    <div className="bg-night py-4"><OfferingsRibbon items={RIBBON}/></div>

    <section className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
      <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-[-0.045em] md:text-5xl">Three simple steps, from first form to final certificate.</h2>
      <FallingPlacards items={STEPS} numbered className="mt-6"/>
    </section>

    <AiShowcase/>

    <section className="mx-auto max-w-7xl px-4 pb-6 pt-16 md:px-8 md:pt-24">
      <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-[-0.045em] md:text-5xl">Everything an event needs, in one place.</h2>
      <div className="mt-12 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-4">{FEATURES.map(({ icon: Icon, title, text }) => <div key={title} className="border-t py-7">
        <Icon className="size-6 text-primary" strokeWidth={1.6}/>
        <h3 className="mt-5 font-bold tracking-tight">{title}</h3><p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p></div>)}</div>
    </section>

    <section className="relative my-14 overflow-hidden bg-placard text-placard-foreground md:my-20">
      <div aria-hidden className="pointer-events-none absolute -top-64 right-0 size-[30rem] translate-x-1/4 rounded-full border border-placard-accent/15 shadow-[0_0_0_2.25rem_var(--placard-ring),0_0_0_4.5rem_var(--placard-ring)]"/>
      <div className="relative mx-auto flex max-w-7xl flex-col items-start gap-8 px-4 py-14 md:flex-row md:items-center md:gap-12 md:px-8 md:py-20">
        <div aria-hidden className="grid size-32 shrink-0 place-items-center rounded-full border border-placard-accent/50 text-placard-accent md:size-36"><div className="-rotate-[8deg] text-center">
          <p className="text-5xl font-semibold leading-none tracking-tighter">{limits.free != null ? limits.free.toLocaleString("en-IN") : "Free"}</p>
          <p className="mt-2 text-[0.65rem] font-medium uppercase tracking-[0.15em]">Certificates</p>
        </div></div>
        <div className="flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-placard-accent">Simple plans for colleges, schools and organizers</p>
          <h2 className="mt-3 max-w-3xl text-3xl font-bold leading-[1.08] tracking-[-0.045em] md:text-[2.6rem]">Start completely free{limits.free != null ? ` — ${limits.free.toLocaleString("en-IN")} certificates` : ""}{limits.free != null && <span className="md:block"> every month.</span>}{limits.free == null && "."}</h2>
          <p className="mt-3 text-sm text-placard-foreground/75">Upgrade only when you grow.</p>
        </div>
        <Button asChild size="lg" className="h-14 shrink-0 bg-placard-foreground px-7 text-placard hover:bg-placard-foreground/90"><Link to="/pricing">See plans & prices <ArrowUpRight/></Link></Button>
      </div>
    </section>

    {events.length > 0 && <section className="mx-auto max-w-7xl px-4 pb-16 pt-4 md:px-8 md:pb-24">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Live on CerGeMA</p><h2 className="mt-4 text-4xl font-bold tracking-[-0.045em] md:text-5xl">Featured events</h2></div>
        <Link to="/events" className="flex items-center gap-3 text-sm font-semibold">See all events <ArrowUpRight className="size-5 text-primary"/></Link></div>
      <div className="grid gap-6 lg:grid-cols-2">{events.map((event, i) => <Link key={event.id} to="/events/$slug" params={{ slug: event.slug }} className="group flex flex-col overflow-hidden border bg-card transition-colors hover:border-primary/60 sm:flex-row">
        <div className={`relative aspect-[16/7] shrink-0 overflow-hidden sm:aspect-auto sm:w-44 ${i % 2 ? "bg-mint" : "bg-placard"}`}><img loading="lazy" decoding="async" src={event.heroImageUrl ?? summitHeroSmall.url} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(summitHeroSmall.url)) e.currentTarget.src = summitHeroSmall.url; else e.currentTarget.hidden = true; }} className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.03]"/></div>
        <div className="min-w-0 flex-1 p-5 md:p-6"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="rounded-full border px-3 py-1 capitalize text-muted-foreground">{event.eventType.replace("_", " ")}</span>{event.isConcluded && <span className="font-medium text-primary">Concluded · Certificates issued</span>}</div>
          <h3 className="mt-5 text-xl font-bold leading-snug tracking-tight">{event.title}</h3><p className="mt-1 text-xs text-muted-foreground">{event.organizationName}</p><p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">{event.description.en}</p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span className="flex items-center gap-2"><CalendarDays className="size-4 text-primary"/>{eventDateRange(event.startDate, event.endDate)}</span><span className="flex items-center gap-2"><MapPin className="size-4 text-primary"/>{event.venueName}</span></div></div>
      </Link>)}</div>
    </section>}
  </main><MobileBar/></div>;
}
