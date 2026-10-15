import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Check, Image as ImageIcon, MapPin, PenLine, QrCode, ScanLine, ShieldCheck, Smartphone, Sparkles, Users } from "lucide-react";
import { getPublicPlanLimits, listPublicEvents } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import summitHero from "@/assets/summit-hero.jpg.asset.json";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [events, limits] = await Promise.all([listPublicEvents(), getPublicPlanLimits().catch(() => ({ free: null, payPerEvent: null, pro: null, enterprise: null }))]);
    return { events, limits };
  },
  head: () => ({ meta: [{ title: "CerGeMA — Smart Events, Instant Certificates" }, { name: "description", content: "Run events and give every participant a beautiful, verifiable certificate. Start free, upgrade when you grow." }, { property: "og:title", content: "CerGeMA — Smart Events, Instant Certificates" }, { property: "og:description", content: "Registration, gate entry and verified certificates for colleges, NGOs and organizers. Start free." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Index,
  errorComponent: ({ reset }) => {
    const router = useRouter();
    return <div className="min-h-screen pb-20"><PublicHeader/><main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-2xl font-semibold">This page couldn't load</h1><p className="mt-2 text-sm text-muted-foreground">Check your connection and try again.</p><Button className="mt-6" onClick={() => { reset(); void router.invalidate(); }}>Try again</Button></main><MobileBar/></div>;
  },
});

const fmt = (n: number | null) => (n == null ? null : n.toLocaleString("en-IN"));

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
  const featured = events[0];
  const plans = [
    { name: "Free", price: "₹0", per: "forever", for: "Students, clubs, NGOs and small workshops", limit: fmt(limits.free) && `${fmt(limits.free)} certificates every month`,
      items: ["Unlimited events", "Easy certificate designer", "Gate entry with phone scan", "Small “Made with CerGeMA” mark"], cta: "Start free", highlight: false },
    { name: "Pay per event", price: "₹799", per: "per event", for: "A single seminar, workshop or fest", limit: fmt(limits.payPerEvent) && `Up to ${fmt(limits.payPerEvent)} certificates for the event`,
      items: ["Everything in Free", "No CerGeMA mark", "Your logo and partner logos", "Up to 3 signatures"], cta: "Plan an event", highlight: false },
    { name: "Institution Pro", price: "₹9,999", per: "per year", for: "Colleges and schools running many events", limit: fmt(limits.pro) && `${fmt(limits.pro)} certificates every month`,
      items: ["Unlimited events all year", "Team of coordinators", "Registration form on your own website", "Saved designs for every department", "Bonus AI credits"], cta: "Choose Pro", highlight: true },
    { name: "Enterprise", price: "Custom", per: "yearly agreement", for: "Universities, government and large networks", limit: fmt(limits.enterprise) && `${fmt(limits.enterprise)}+ certificates every month`,
      items: ["Everything in Pro", "Your own web address", "Dedicated onboarding & support", "Custom limits"], cta: "Talk to us", highlight: false },
  ];

  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><main>
    <section className="relative min-h-[70vh] overflow-hidden bg-foreground text-background">
      <img src={summitHero.url} alt="Students and educators at a conference" className="absolute inset-0 size-full object-cover opacity-55"/>
      <div className="absolute inset-0 bg-hero-scrim"/>
      <div className="relative mx-auto flex min-h-[70vh] max-w-7xl items-end px-4 pb-14 pt-24 md:px-8 md:pb-20"><div className="max-w-3xl">
        <Badge className="mb-5 bg-accent text-accent-foreground hover:bg-accent"><Sparkles/> For colleges, NGOs & event organizers</Badge>
        <h1 className="font-display text-4xl font-semibold leading-tight sm:text-6xl md:text-7xl">Smart events. Instant certificates.</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-background/80 md:text-lg">Take registrations, check people in at the gate and give everyone a beautiful certificate they can verify anytime — in English and their own language.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90"><Link to="/auth">Start free <ArrowRight/></Link></Button>
          <Button asChild size="lg" variant="outline" className="border-background/30 bg-background/10 text-background hover:bg-background/20 hover:text-background"><Link to="/download"><QrCode/>Find my certificate</Link></Button>
        </div>
      </div></div>
    </section>

    <section className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <p className="text-sm font-semibold uppercase text-primary">How it works</p>
      <h2 className="mt-2 font-display text-3xl font-semibold">Three simple steps</h2>
      <div className="mt-8 grid gap-5 md:grid-cols-3">{STEPS.map(({ icon: Icon, title, text }, i) => <div key={title} className="rounded-md border bg-card p-6">
        <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground font-semibold">{i + 1}</span><Icon className="size-5 text-primary"/></div>
        <h3 className="mt-4 text-lg font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p></div>)}</div>
    </section>

    <section className="border-y bg-muted/50"><div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <p className="text-sm font-semibold uppercase text-primary">What you get</p>
      <h2 className="mt-2 font-display text-3xl font-semibold">Everything an event needs, in one place</h2>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{FEATURES.map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Icon/></span>
        <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p></div></div>)}</div>
    </div></section>

    <section className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <p className="text-sm font-semibold uppercase text-primary">Plans</p>
      <h2 className="mt-2 font-display text-3xl font-semibold">Start free. Grow when you need to.</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">One account for everything. Attending an event and downloading your certificate is always free.</p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{plans.map((p) => <div key={p.name} className={`flex flex-col rounded-md border bg-card p-6 ${p.highlight ? "border-primary shadow-xl ring-1 ring-primary" : ""}`}>
        {p.highlight && <Badge className="mb-3 w-fit">Most popular</Badge>}
        <h3 className="text-lg font-semibold">{p.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{p.for}</p>
        <p className="mt-4"><span className="font-display text-3xl font-semibold">{p.price}</span> <span className="text-sm text-muted-foreground">{p.per}</span></p>
        {p.limit && <p className="mt-3 rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">{p.limit}</p>}
        <ul className="mt-4 flex-1 space-y-2 text-sm">{p.items.map((it) => <li key={it} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary"/>{it}</li>)}</ul>
        <Button asChild className="mt-6" variant={p.highlight ? "default" : "outline"}><Link to="/auth">{p.cta}</Link></Button>
      </div>)}</div>
      <p className="mt-4 text-xs text-muted-foreground">Optional AI helpers (writing text, designing borders) use prepaid credits on any plan.</p>
    </section>

    {events.length > 0 && <section className="border-t bg-muted/30"><div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase text-primary">Live on CerGeMA</p><h2 className="mt-2 font-display text-3xl font-semibold">Events happening now</h2></div>
        {featured && <Link to="/events/$slug" params={{ slug: featured.slug }} className="hidden text-sm font-medium text-primary sm:block">See featured →</Link>}</div>
      <div className="grid gap-5 lg:grid-cols-2">{events.map((event) => <Link key={event.id} to="/events/$slug" params={{ slug: event.slug }} className="group overflow-hidden rounded-md border bg-card transition hover:-translate-y-1 hover:shadow-xl">
        <div className="aspect-[16/7] overflow-hidden bg-muted"><img src={event.heroImageUrl ?? summitHero.url} alt="" onError={(e) => { if (e.currentTarget.src !== summitHero.url) e.currentTarget.src = summitHero.url; }} className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"/></div>
        <div className="p-5 md:p-6"><div className="flex items-center justify-between gap-3"><Badge variant="secondary" className="capitalize">{event.eventType.replace("_", " ")}</Badge><span className="text-xs text-muted-foreground">{event.organizationName}</span></div>
          <h3 className="mt-4 font-display text-2xl font-semibold">{event.title}</h3><p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{event.description.en}</p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span className="flex items-center gap-2"><CalendarDays className="size-4 text-primary"/>{new Date(event.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span><span className="flex items-center gap-2"><MapPin className="size-4 text-primary"/>{event.venueName}</span></div></div>
      </Link>)}</div>
    </div></section>}
  </main><MobileBar/></div>;
}
