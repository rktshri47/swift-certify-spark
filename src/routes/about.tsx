import { createFileRoute, Link } from "@tanstack/react-router";
import { HeartHandshake, Languages, ShieldCheck, Users } from "@/components/icons";
import { PublicHeader } from "@/components/PublicHeader";
import { PageHero } from "@/components/PageHero";
import { SiteFooter } from "@/components/home/SiteFooter";
import { BlurWords, Rise } from "@/components/motion";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { AiShowcase } from "@/components/AiShowcase";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: "About CerGeMA — by Mangal Hands" }, { name: "description", content: "CerGeMA helps colleges, NGOs and organizers run events and give every participant a genuine, verifiable certificate." }, { property: "og:title", content: "About CerGeMA — by Mangal Hands" }, { property: "og:description", content: "Why we built CerGeMA and how it helps institutions run events with less effort." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://cergema.mangalhands.com/about" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://cergema.mangalhands.com/about" }] }),
  component: AboutPage,
});

const VALUES = [
  { icon: Users, title: "Made for institutions", text: "Colleges, schools, NGOs and clubs run many events. CerGeMA keeps registrations, entry and certificates in one place." },
  { icon: ShieldCheck, title: "Genuine, for life", text: "Every certificate can be checked online by anyone, anytime — so fake copies are easy to spot." },
  { icon: Languages, title: "In your language", text: "Names and text in English and Indian languages, side by side, so every participant feels respected." },
  { icon: HeartHandshake, title: "Mangal Hands", text: "Built with care by Mangal Hands — helping hands that make good work simple for everyone." },
];

function AboutPage() {
  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><PageHero eyebrow="About us" title="What is" accent="CerGeMA?"><p>CerGeMA is a simple tool for anyone who organizes events — a seminar, a workshop, a fest or a training camp. Participants register with one link, are welcomed at the gate with a phone scan, and receive a beautiful certificate the moment the event is done.</p><p className="mt-4">No more typing hundreds of names, printing late at night, or answering "Is this certificate real?" calls. You focus on the event; CerGeMA takes care of the rest.</p></PageHero><main className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-24">
    <div className="grid gap-4 sm:grid-cols-2">{VALUES.map(({ icon: Icon, title, text }, i) => <Rise key={title} delay={(i % 2) * 0.1} className="h-full"><div className="flex h-full gap-5 rounded-2xl border bg-card p-6">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon/></span>
      <div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p></div></div></Rise>)}</div>
    <div className="mt-4 rounded-3xl bg-placard p-7 text-placard-foreground md:p-14">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-placard-accent">How we are different</p>
      <h2 className="mt-3 max-w-4xl text-3xl font-semibold leading-tight md:text-5xl"><BlurWords text="Design tools make one certificate at a time. CerGeMA makes" accent="all of them." accentClass="text-placard-accent"/></h2>
      <p className="mt-5 max-w-3xl leading-7 text-placard-foreground/75">In regular design apps you type every name by hand. With CerGeMA, AI prepares the design from your event details, and every participant's certificate — even 500 or more — is ready in minutes, each one genuine and checkable online.</p>
    </div>
    <div className="mt-20">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Before vs. after</p>
      <h2 className="mt-3 text-3xl font-semibold leading-tight md:text-5xl"><BlurWords text="A month of headache, now" accent="a few minutes." accentClass="text-primary"/></h2>
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border bg-muted/50 p-6"><h3 className="font-semibold text-muted-foreground">Before CerGeMA</h3><ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
          {["Typing the event form by hand from the poster", "Abstracts scattered across email and WhatsApp", "15–20 days with a DTP operator for the souvenir", "Fixing name spellings one by one, late at night", "Calls asking \"Is this certificate real?\""].map((t) => <li key={t}>✕ {t}</li>)}</ul></div>
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6"><h3 className="font-semibold text-primary">With CerGeMA</h3><ul className="mt-3 space-y-2 text-sm leading-6">
          {["Upload the poster — event is live in a minute", "Authors submit; AI fills the form for them", "1-Click Souvenir Book, ready to print", "500+ certificates with names and paper titles, instantly", "Anyone can check any certificate online, for life"].map((t) => <li key={t}>✓ {t}</li>)}</ul></div>
      </div>
      <p className="mt-4 text-sm font-medium text-primary">Around 90% less manual work — and no DTP or designer cost.</p>
    </div>
  </main>
  <div className="px-2"><AiShowcase/></div>
  <div className="mx-auto flex max-w-7xl flex-wrap gap-3 px-4 py-12 md:px-8"><Button asChild size="lg"><Link to="/auth">Start free</Link></Button><Button asChild size="lg" variant="outline"><Link to="/pricing">See plans</Link></Button></div><div className="px-2 md:pb-2"><SiteFooter/></div>
  <MobileBar/></div>;
}
