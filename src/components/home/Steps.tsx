import { motion } from "motion/react";
import { CheckCircle, LinkSimple, SealCheck } from "@phosphor-icons/react";
import { BlurWords, Rise } from "@/components/motion";

const ease = [0.2, 0.7, 0.2, 1] as const;
const once = { once: true } as const;

function CreateArt() {
  return <div className="w-60 rounded-xl border bg-card p-4 shadow-lg">{[70, 92, 54].map((w, i) => <div key={w} className="mb-3 rounded-lg border bg-background px-3 py-2.5"><motion.div initial={{ width: 0 }} whileInView={{ width: `${w}%` }} viewport={once} transition={{ duration: 0.8, delay: 0.3 + i * 0.25, ease }} className="h-2 rounded-full bg-foreground/70"/></div>)}
    <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={once} transition={{ delay: 1.2 }} className="flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"><LinkSimple weight="bold" className="size-4"/>Registration link<CheckCircle weight="fill" className="ml-auto size-4"/></motion.div></div>;
}
function GateArt() {
  return <svg viewBox="0 0 260 170" className="w-64" aria-hidden><defs><linearGradient id="gate-col" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ember)" stopOpacity=".7"/><stop offset="1" stopColor="var(--ember)" stopOpacity=".05"/></linearGradient></defs>
    {Array.from({ length: 7 }, (_, i) => <rect key={i} x={8 + i * 35} y="20" width="29" height="130" rx="7" fill={i === 4 ? "url(#gate-col)" : "var(--border)"} opacity={i === 4 ? 1 : 0.45}/>)}
    <motion.path d="M8 118 C35 60 55 60 78 104 S115 140 128 92 S150 40 163 46 S195 130 212 104 S240 78 252 84" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={once} transition={{ duration: 1.8, delay: 0.3, ease: "easeInOut" }}/>
    <motion.circle cx="163" cy="46" r="7" fill="var(--ember)" stroke="var(--card)" strokeWidth="3" initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={once} transition={{ delay: 1.5 }}/></svg>;
}
function InstantArt() {
  return <div className="relative h-44 w-60">{[0, 1, 2].map((i) => <motion.div key={i} initial={{ y: 60, opacity: 0 }} whileInView={{ y: i * 26, opacity: 1 }} viewport={once} transition={{ duration: 0.8, delay: 0.3 + i * 0.18, ease }} style={{ scale: 0.86 + i * 0.07 }} className="absolute inset-x-0 top-0 rounded-xl border bg-paper p-4 text-ink shadow-lg"><div className="flex items-center gap-3"><SealCheck weight="fill" className="size-9 text-ember"/><div className="flex-1"><div className="h-2.5 w-24 rounded-full bg-ink/75"/><div className="mt-2 h-1.5 w-32 rounded-full bg-ink/15"/></div></div><div className="mt-4 h-1.5 w-full rounded-full bg-ink/10"/><div className="mt-2 h-1.5 w-2/3 rounded-full bg-ink/10"/></motion.div>)}</div>;
}

const STEPS = [
  { art: CreateArt, title: "Create your event", text: "Add the details, your logo and partners. Share one link for registration." },
  { art: GateArt, title: "Welcome people at the gate", text: "Scan each entry pass with any phone — works even with weak internet." },
  { art: InstantArt, title: "Certificates, instantly", text: "Every attendee gets a print-ready certificate anyone can verify online." },
];

export function Steps() {
  return <section className="rounded-3xl bg-card px-4 py-16 sm:px-8 md:py-24">
    <h2 className="mx-auto max-w-3xl text-center text-4xl font-semibold leading-[1.08] md:text-5xl"><BlurWords text="Three simple steps, from first form to final" accent="certificate." accentClass="text-primary"/></h2>
    <ol className="mx-auto mt-14 grid max-w-7xl gap-3 md:grid-cols-3">{STEPS.map(({ art: Art, title, text }, i) => <li key={title}><Rise delay={i * 0.14} className="h-full"><div className="flex h-full flex-col rounded-2xl border bg-background text-center"><div className="grid h-72 place-items-center overflow-hidden px-5"><Art/></div><div className="px-7 pb-9"><h3 className="text-xl font-semibold">{title}</h3><p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-muted-foreground">{text}</p></div></div></Rise></li>)}</ol>
  </section>;
}
