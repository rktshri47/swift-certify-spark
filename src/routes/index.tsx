import { eventDateRange } from "@/lib/event-dates";
import { coverStyle } from "@/lib/picture-fit";
import { Await, createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, CalendarDots, MapPin, QrCode } from "@phosphor-icons/react";
import { MotionConfig } from "motion/react";
import { getPublicPlanLimits, listFeaturedEvents } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { useSessionEmail } from "@/hooks/use-session";
import summitHero from "@/assets/summit-hero.webp.asset.json";
import summitHeroSmall from "@/assets/summit-hero-small.webp.asset.json";
import { AiShowcase } from "@/components/AiShowcase";
import { HeroDemo } from "@/components/HeroDemo";
import { Faq } from "@/components/home/Faq";
import { Features } from "@/components/home/Features";
import { Intro } from "@/components/home/Intro";
import { SiteFooter } from "@/components/home/SiteFooter";
import { Steps } from "@/components/home/Steps";
import { BlurWords, OfferingsRibbon, Rise, SmoothScroll } from "@/components/motion";
import { HOME_FAQ } from "@/lib/faq";

export const Route = createFileRoute("/")({
  // Not awaited: the page is sent straight away and these two parts are filled in as they arrive.
  loader: () => ({
    events: listFeaturedEvents().catch(() => []),
    free: getPublicPlanLimits().then((l) => l.free, () => null),
  }),
  head: () => ({ meta: [{ title: "Utsara — Smart Events, Instant Certificates" }, { name: "description", content: "Run events and give every participant a beautiful, verifiable certificate. Start free, upgrade when you grow." }, { property: "og:title", content: "Utsara — Smart Events, Instant Certificates" }, { property: "og:description", content: "Registration, gate entry and verified certificates for colleges, NGOs and organizers. Start free." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, ...(summitHero.url.startsWith("https://") ? [{ property: "og:image", content: summitHero.url }, { name: "twitter:image", content: summitHero.url }] : [])] }),
  component: Index,
  errorComponent: ({ reset }) => {
    const router = useRouter();
    return <div className="min-h-screen pb-20"><PublicHeader/><main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-2xl font-semibold">This page couldn't load</h1><p className="mt-2 text-sm text-muted-foreground">Check your connection and try again.</p><Button className="mt-6" onClick={() => { reset(); void router.invalidate(); }}>Try again</Button></main><MobileBar/></div>;
  },
});


const RIBBON = ["Print-ready certificates", "1-Click souvenir book", "English + Hindi, side by side", "QR verification for life", "Gate entry on any phone", "Registration & fee collection", "Papers & abstracts", "Your team, your roles"];

function Index() {
  const { events, free } = Route.useLoaderData();
  const email = useSessionEmail();

  return <MotionConfig reducedMotion="user"><div className="min-h-screen bg-background pb-20 text-foreground md:pb-2"><Intro/><SmoothScroll/><PublicHeader/><main className="space-y-2 px-2">
    <section className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night text-night-foreground"><div className="relative z-10 mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 md:py-20 lg:min-h-[calc(100svh-11.5rem)] lg:grid-cols-2 lg:items-center lg:gap-16">
      <div>
        <h1 className="text-5xl font-semibold leading-[1.02] sm:text-6xl xl:text-7xl"><BlurWords now text="Smart events. Instant" accent="certificates." accentClass="text-ember"/></h1>
        <p className="blur-block mt-7 max-w-xl text-base leading-7 text-night-foreground/75 [animation-delay:.35s] md:text-lg md:leading-8">Take registrations, check people in at the gate and let AI design a beautiful certificate for everyone — verifiable anytime, in English and their own language.</p>
        <div className="blur-block mt-9 flex flex-wrap gap-3 [animation-delay:.5s]">
          <Button asChild size="lg" className="h-13 rounded-full bg-ember px-7 text-night hover:bg-ember/90">{email ? <Link to="/dashboard">Go to my account <ArrowRight weight="bold"/></Link> : <Link to="/auth">Start free <ArrowRight weight="bold"/></Link>}</Button>
          <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-night-foreground/25 bg-night-foreground/5 px-7 text-night-foreground hover:bg-night-foreground/15 hover:text-night-foreground"><Link to="/download"><QrCode/>Find my certificate</Link></Button>
        </div>
      </div>
      <div className="blur-block [animation-delay:.6s]"><HeroDemo/></div>
    </div></section>

    <div className="rounded-3xl bg-night py-7"><OfferingsRibbon items={RIBBON}/></div>

    <Steps/>
    <AiShowcase/>
    <Features/>

    <Await promise={free} fallback={<FreePlacard free={null}/>}>{(n) => <FreePlacard free={n}/>}</Await>

    <Await promise={events} fallback={<FeaturedSkeleton/>}>{(list) => <Featured events={list}/>}</Await>

    <div className="px-2 py-16 sm:px-6 md:py-24"><Faq items={HOME_FAQ}/></div>
    <SiteFooter/>
  </main><MobileBar/></div></MotionConfig>;
}

function FreePlacard({ free }: { free: number | null }) {
  return <section className="relative overflow-hidden rounded-3xl bg-placard text-placard-foreground">
      <div aria-hidden className="pointer-events-none absolute -top-64 right-0 size-[30rem] translate-x-1/4 rounded-full border border-placard-accent/15 shadow-[0_0_0_2.25rem_var(--placard-ring),0_0_0_4.5rem_var(--placard-ring)]"/>
      <div className="relative mx-auto flex max-w-7xl flex-col items-start gap-8 px-5 py-14 sm:px-8 md:flex-row md:items-center md:gap-12 md:py-20">
        <div aria-hidden className="grid size-32 shrink-0 place-items-center rounded-full border border-placard-accent/50 text-placard-accent md:size-36"><div className="-rotate-[8deg] text-center">
          <p className="text-5xl font-semibold leading-none tracking-tighter">{free != null ? free.toLocaleString("en-IN") : "Free"}</p>
          <p className="mt-2 text-[0.65rem] font-medium uppercase tracking-[0.15em]">Certificates</p>
        </div></div>
        <div className="flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-placard-accent">Simple plans for colleges, schools and organizers</p>
          <h2 className="mt-3 max-w-3xl text-3xl font-semibold leading-[1.1] md:text-[2.6rem]">Start completely free{free != null ? ` — ${free.toLocaleString("en-IN")} certificates` : ""}{free != null && <span className="md:block"> every month.</span>}{free == null && "."}</h2>
          <p className="mt-3 text-sm text-placard-foreground/75">Upgrade only when you grow.</p>
        </div>
        <Button asChild size="lg" className="h-13 shrink-0 rounded-full bg-placard-foreground px-7 text-placard hover:bg-placard-foreground/90"><Link to="/pricing">See plans & prices <ArrowUpRight/></Link></Button>
      </div>
    </section>;
}

function Featured({ events }: { events: Awaited<ReturnType<typeof listFeaturedEvents>> }) {
  if (events.length === 0) return null;
  return <section className="rounded-3xl bg-card px-4 py-16 sm:px-8 md:py-24"><div className="mx-auto max-w-7xl">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Live on Utsara</p><h2 className="mt-4 text-4xl font-semibold md:text-5xl"><BlurWords text="Featured" accent="events" accentClass="text-primary"/></h2></div>
        <Link to="/events" className="flex items-center gap-3 text-sm font-semibold">See all events <ArrowUpRight className="size-5 text-primary"/></Link></div>
      <div className="grid gap-6 lg:grid-cols-2">{events.map((event, i) => <Rise key={event.id} delay={(i % 2) * 0.1}><Link to="/events/$slug" params={{ slug: event.slug }} className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-background transition-colors hover:border-primary/60 sm:flex-row">
        <div className={`relative aspect-[16/7] shrink-0 overflow-hidden sm:aspect-auto sm:w-44 ${i % 2 ? "bg-mint" : "bg-placard"}`}><img loading="lazy" decoding="async" src={event.heroImageUrl ?? summitHeroSmall.url} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(summitHeroSmall.url)) e.currentTarget.src = summitHeroSmall.url; else e.currentTarget.hidden = true; }} style={event.heroImageUrl ? coverStyle(event.content.cover_fit) : undefined} className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.03]"/></div>
        <div className="min-w-0 flex-1 p-5 md:p-6"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="rounded-full border px-3 py-1 capitalize text-muted-foreground">{event.eventType.replace("_", " ")}</span>{event.isConcluded && <span className="font-medium text-primary">Concluded · Certificates issued</span>}</div>
          <h3 className="mt-5 text-xl font-semibold leading-snug">{event.title}</h3><p className="mt-1 text-xs text-muted-foreground">{event.organizationName}</p><p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">{event.description.en}</p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span className="flex items-center gap-2"><CalendarDots weight="duotone" className="size-4 text-primary"/>{eventDateRange(event.startDate, event.endDate)}</span><span className="flex items-center gap-2"><MapPin weight="duotone" className="size-4 text-primary"/>{event.venueName}</span></div></div>
      </Link></Rise>)}</div>
    </div></section>;
}

function FeaturedSkeleton() {
  return <section role="status" aria-label="Loading events" className="rounded-3xl bg-card px-4 py-16 sm:px-8 md:py-24"><div className="mx-auto max-w-7xl"><div className="h-12 w-72 max-w-full animate-pulse rounded-xl bg-muted motion-reduce:animate-none"/><div className="mt-10 grid gap-6 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-64 animate-pulse rounded-2xl border bg-background motion-reduce:animate-none"/>)}</div></div></section>;
}
