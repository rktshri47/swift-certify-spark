import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, FileImage, FileText, Languages, Printer, QrCode, ScanLine, ShieldCheck, Sparkles, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CountTo, FallingPlacards, OfferingsRibbon } from "@/components/motion";

const AI_FEATURES = [
  { icon: FileImage, title: "Poster to live event in a minute", text: "Upload your poster or brochure. AI fills in the event name, topic, dates and venue — no typing." },
  { icon: FileText, title: "Papers & abstracts collect themselves", text: "Authors upload Word or PDF; AI fills the form neatly. No more files lost in email and WhatsApp." },
  { icon: BookOpen, title: "1-Click Souvenir Book", text: "All accepted abstracts become a print-ready A4 souvenir with contents page — no DTP operator, no late nights." },
  { icon: ShieldCheck, title: "Every certificate, instantly", text: "Name, institution and paper title placed perfectly for 500+ people, in English and Hindi, each one checkable online." },
];

const SAVINGS = [
  { value: <CountTo from={0} to={90} suffix="%"/>, label: "less manual work — AI fills the forms, you just approve" },
  { value: <CountTo from={500} to={0} prefix="₹"/>, label: "spent on designers or DTP operators" },
  { value: "Minutes", label: "not weeks — from poster to printed souvenir" },
];

const OFFERS = [
  { icon: Printer, title: "Print-ready certificates", text: "Sharp enough to frame, light enough for WhatsApp." },
  { icon: BookOpen, title: "1-Click souvenir book", text: "Accepted abstracts become a print-ready A4 book." },
  { icon: Languages, title: "English + Hindi, side by side", text: "Names and text in your own language." },
  { icon: QrCode, title: "QR verification for life", text: "Anyone can scan to prove a certificate is genuine." },
  { icon: ScanLine, title: "Gate entry on any phone", text: "Scan passes even with weak internet." },
  { icon: Wallet, title: "Registration & fee collection", text: "Free or paid events, one shareable link." },
  { icon: FileText, title: "Papers & abstracts", text: "Authors upload; AI fills the form neatly." },
  { icon: Users, title: "Your team, your roles", text: "Coordinators and volunteers, each with the right access." },
];

export function AiShowcase({ cta = true }: { cta?: boolean }) {
  return <section className="relative overflow-hidden bg-foreground text-background">
    <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <div className="max-w-3xl">
        <p className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-semibold uppercase text-accent-foreground"><Sparkles className="size-3.5"/> Powered by AI</p>
        <h2 className="mt-4 font-display text-3xl font-semibold leading-tight md:text-5xl">Weeks of typing, DTP and publishing — done in minutes.</h2>
        <p className="mt-4 text-base leading-7 text-background/75 md:text-lg">From the first poster to the last certificate, CerGeMA takes the headache away. You review and approve; AI does the rest.</p>
      </div>
      <div className="mt-8 grid grid-cols-3 gap-3 md:max-w-3xl">{SAVINGS.map((s) => <div key={s.label} className="rounded-md border border-accent/40 bg-accent/10 p-4">
        <p className="font-display text-2xl font-semibold text-accent md:text-4xl">{s.value}</p>
        <p className="mt-1 text-xs leading-5 text-background/75 md:text-sm">{s.label}</p>
      </div>)}</div>
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{AI_FEATURES.map(({ icon: Icon, title, text }) => <div key={title} className="rounded-md border border-background/15 bg-background/5 p-6">
        <span className="grid size-11 place-items-center rounded-md bg-accent text-accent-foreground"><Icon/></span>
        <h3 className="mt-4 text-lg font-semibold">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-background/70">{text}</p>
      </div>)}</div>
      <OfferingsRibbon items={OFFERS.map((o) => o.title)}/>
      <div className="mt-4"><p className="text-sm font-semibold uppercase text-accent">Everything we offer</p><FallingPlacards items={OFFERS} dark/></div>
      <div className="mt-10 flex flex-col gap-5 rounded-md border border-accent/40 bg-accent/10 p-5 md:flex-row md:items-center md:justify-between">
        <p className="flex items-start gap-3 text-sm leading-6 text-background/85"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent"/>Every name, logo and verification code is placed exactly right by CerGeMA itself — never guessed — so each certificate stays accurate and genuine.</p>
        {cta && <Button asChild className="shrink-0 bg-accent text-accent-foreground hover:bg-accent/90"><Link to="/auth">TRY IT FOR FREE <ArrowRight/></Link></Button>}
      </div>
    </div>
  </section>;
}
