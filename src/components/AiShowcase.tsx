import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, BookOpenText, FileArrowUp, ImageSquare, SealCheck, ShieldCheck } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { LiveIcon } from "@/components/LiveIcon";
import { BlurWords, CountTo, Rise } from "@/components/motion";
import robotArt from "@/assets/ai-robot.webp";

const AI_FEATURES = [
  { icon: ImageSquare, title: "Poster to live event in a minute", text: "Upload your poster or brochure. AI fills in the event name, topic, dates and venue — no typing." },
  { icon: FileArrowUp, title: "Papers & abstracts collect themselves", text: "Authors upload Word or PDF; AI fills the form neatly. No more files lost in email and WhatsApp." },
  { icon: BookOpenText, title: "1-Click Souvenir Book", text: "All accepted abstracts become a print-ready A4 souvenir with contents page — no DTP operator, no late nights." },
  { icon: SealCheck, title: "Every certificate, instantly", text: "Name, institution and paper title placed perfectly for 500+ people, in English and Hindi, each one checkable online." },
];

const SAVINGS = [
  { value: <CountTo from={0} to={90} suffix="%"/>, label: "less manual work" },
  { value: <CountTo from={500} to={0} prefix="₹"/>, label: "DTP & designer cost" },
  { value: "Minutes", label: "not weeks, for souvenir & certificates" },
];

export function AiShowcase({ cta = true, linked = true }: { cta?: boolean; /** Whether each feature opens the sign-in page. */ linked?: boolean }) {
  return <section id="platform" className="relative scroll-mt-16 overflow-hidden rounded-3xl bg-night text-night-foreground">
    <div className="relative mx-auto max-w-7xl px-5 py-16 sm:px-8 md:py-24">
      <div className="grid gap-14 lg:grid-cols-2 lg:items-center lg:gap-20">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Powered by AI</p>
          <h2 className="mt-6 text-4xl font-semibold leading-[1.05] sm:text-5xl xl:text-6xl"><BlurWords text="Weeks of typing, DTP and publishing —" accent="done in minutes." accentClass="text-primary"/></h2>
          <p className="mt-7 max-w-md text-base leading-7 text-night-foreground/70">From the first poster to the last certificate, Utsara takes the headache away. You review and approve; AI does the rest.</p>
          <dl className="mt-10 grid grid-cols-3 gap-5 border-t border-night-foreground/20 pt-8">{SAVINGS.map((s) => <div key={s.label} className="flex flex-col">
            <dt className="order-2 mt-2 text-xs leading-5 text-night-foreground/65">{s.label}</dt>
            <dd className="text-2xl font-bold tracking-tight sm:text-3xl">{s.value}</dd>
          </div>)}</dl>
        </div>
        <img src={robotArt} alt="" width={1000} height={750} loading="lazy" decoding="async" className="mx-auto h-auto w-full max-w-md lg:max-w-none"/>
      </div>
      <ol className="mt-14 grid gap-x-16 md:grid-cols-2">{AI_FEATURES.map(({ icon: Icon, title, text }, i) => {
        const body = <>
            <span className="relative grid size-16 shrink-0 place-items-center rounded-2xl border border-night-foreground/20 text-primary transition-colors group-hover:border-ember/70 sm:size-20">
              <span aria-hidden className="absolute right-1.5 top-1 text-[0.6rem] tabular-nums text-primary">0{i + 1}</span>
              <span className="grid size-11 place-items-center rounded-full border border-night-foreground/10 sm:size-14"><LiveIcon icon={Icon} className="size-7 sm:size-8"/></span>
            </span>
            <span className="min-w-0 flex-1"><span className="block text-base font-bold tracking-tight sm:text-lg">{title}</span><span className="mt-1.5 block text-sm leading-6 text-night-foreground/65">{text}</span></span>
          </>;
        return <li key={title} className="border-t border-night-foreground/20"><Rise delay={i * 0.1}>
          {linked ? <Link to="/auth" className="live group flex items-center gap-5 py-6 outline-none focus-visible:bg-night-foreground/5 sm:gap-8">{body}
            <ArrowUpRight aria-hidden className="hidden size-5 shrink-0 text-primary transition-transform group-hover:-translate-y-1 group-hover:translate-x-1 sm:block"/>
          </Link> : <div className="flex items-center gap-5 py-6 sm:gap-8">{body}</div>}</Rise>
        </li>; })}</ol>
      <div className="mt-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <p className="flex max-w-2xl items-start gap-3 text-sm leading-6 text-night-foreground/75"><ShieldCheck weight="duotone" className="mt-0.5 size-5 shrink-0 text-primary"/>Every name, logo and verification code is placed exactly right by Utsara itself — never guessed — so each certificate stays accurate and genuine.</p>
        {cta && <Button asChild size="lg" className="h-13 shrink-0 self-start rounded-full bg-ember px-7 text-ember-foreground hover:bg-ember/90 md:self-auto"><Link to="/auth">TRY IT FOR FREE <ArrowRight/></Link></Button>}
      </div>
    </div>
  </section>;
}
