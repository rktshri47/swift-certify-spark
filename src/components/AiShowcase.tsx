import { Link } from "@tanstack/react-router";
import { ArrowRight, FileImage, Languages, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const AI_FEATURES = [
  { icon: FileImage, title: "Upload your event poster", text: "Our AI reads your poster or flyer and fills in the event name, topic and dates for you." },
  { icon: Wand2, title: "A beautiful design in one click", text: "Get an elegant border and background made for your event — or turn any old certificate into a clean, reusable design." },
  { icon: Languages, title: "Kind words, written for you", text: "AI writes a respectful certificate message in English and Hindi, ready to use or edit." },
];

export function AiShowcase({ cta = true }: { cta?: boolean }) {
  return <section className="relative overflow-hidden bg-foreground text-background">
    <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
      <div className="max-w-3xl">
        <p className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs font-semibold uppercase text-accent-foreground"><Sparkles className="size-3.5"/> Powered by AI</p>
        <h2 className="mt-4 font-display text-3xl font-semibold leading-tight md:text-5xl">Certificate design in minutes, not days.</h2>
        <p className="mt-4 text-base leading-7 text-background/75 md:text-lg">No designer needed. Tell CerGeMA about your event and let AI do the hard work — you just review and approve.</p>
      </div>
      <div className="mt-10 grid gap-5 md:grid-cols-3">{AI_FEATURES.map(({ icon: Icon, title, text }) => <div key={title} className="rounded-md border border-background/15 bg-background/5 p-6">
        <span className="grid size-11 place-items-center rounded-md bg-accent text-accent-foreground"><Icon/></span>
        <h3 className="mt-4 text-lg font-semibold">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-background/70">{text}</p>
      </div>)}</div>
      <div className="mt-8 flex flex-col gap-5 rounded-md border border-accent/40 bg-accent/10 p-5 md:flex-row md:items-center md:justify-between">
        <p className="flex items-start gap-3 text-sm leading-6 text-background/85"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent"/>Every name, logo and verification code is placed exactly right by CerGeMA itself — never guessed — so each certificate stays accurate and genuine.</p>
        {cta && <Button asChild className="shrink-0 bg-accent text-accent-foreground hover:bg-accent/90"><Link to="/auth">Try it free <ArrowRight/></Link></Button>}
      </div>
    </div>
  </section>;
}
