import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles, FileText, Check, RotateCcw } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { PASS_LABEL } from "@/lib/event-level";

const WHO = [
  { id: "solo", label: "A single event or small group", hint: "Workshop, webinar, club or community event" },
  { id: "org", label: "An organization or agency", hint: "Conference, fest, NGO drive or corporate training" },
  { id: "yearly", label: "Many events through the year", hint: "Several departments or a regular training calendar" },
] as const;
const NEED = [
  { id: "certificates", label: "Just certificates", hint: "Certificate Lite · Add names or upload a sheet" },
  { id: "basic", label: "Registration and instant certificates", hint: "Free or paid event" },
  { id: "brand", label: "My logo, no watermark, Hindi + English", hint: "Bilingual certificates in your branding" },
  { id: "papers", label: "Certificates + papers & souvenir book", hint: "Online abstracts and a print-ready book in one click" },
] as const;

type Who = (typeof WHO)[number]["id"];
type Need = (typeof NEED)[number]["id"];

function suggest(w: Who, n: Need, count = 0, freeLimit: number | null = null) {
  const over = freeLimit != null && count > freeLimit;
  if (over && (n === "certificates" || (n === "basic" && w !== "yearly"))) return w === "yearly"
    ? { plan: "Institution Pro", why: `${count.toLocaleString("en-IN")} certificates is above the free monthly allowance of ${freeLimit.toLocaleString("en-IN")}. One yearly plan covers every event.` }
    : { plan: "Full Event Pass", why: `${count.toLocaleString("en-IN")} certificates is above the free monthly allowance of ${freeLimit.toLocaleString("en-IN")}. Pay once for this event: your logo, no watermark, and a bigger limit.` };
  if (n === "certificates") return { plan: "Free · Certificate Lite", why: "Start with the Free plan. Certificate Lite is also included on every other plan. Create unlimited batches without an Event Pass. Your applicable monthly free certificate allowance is used first, then wallet credits; batches share the allowance." };
  if (w === "yearly") return { plan: "Institution Pro", why: "One yearly plan covers every department and event, with a team of coordinators, saved designs and bonus AI credits." };
  if (n === "basic" && w === "solo") return { plan: "Free", why: "Start today at no cost. Registration, phone-scan entry and verifiable certificates are all included." };
  if (n === "basic") return { plan: "Free (upgrade any time)", why: "Begin free. When you want your own logo or a bigger event, buy a Standard Event Pass." };
  if (n === "papers") return { plan: "Conference Pro Pass", why: "Pay once for this event: everything in Standard, plus online abstracts, review and a print-ready souvenir book (compilation uses credits)." };
  return { plan: "Standard Event Pass", why: "Pay once for this event: your logo and partner logos, no watermark, and Hindi + English certificates." };
}

/** The pricing card a suggestion points at. */
const cardFor = (plan: string) => plan.startsWith("Free") ? "Free" : plan === "Full Event Pass" ? PASS_LABEL.standard : plan;

function Choice<T extends string>({ items, value, onChange }: { items: readonly { id: T; label: string; hint: string }[]; value: T | null; onChange: (v: T) => void }) {
  return <div className="mt-6 grid gap-3">{items.map((i) => (
    <button key={i.id} type="button" onClick={() => onChange(i.id)} aria-pressed={value === i.id}
      className={`group flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-left outline-none transition duration-200 hover:translate-x-1 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] motion-reduce:transform-none ${value === i.id ? "border-primary bg-accent" : "bg-background hover:border-primary/50"}`}>
      <span><span className="block font-semibold">{i.label}</span><span className="mt-0.5 block text-sm text-muted-foreground">{i.hint}</span></span>
      <span className={`grid size-7 shrink-0 place-items-center rounded-full border transition-colors ${value === i.id ? "border-primary bg-primary text-primary-foreground" : "text-transparent group-hover:border-primary"}`}><Check className="size-4"/></span>
    </button>))}</div>;
}

function downloadProposal() {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  f.src = "/proposal?print=1";
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 120000);
}

export function PlanFinder({ onSuggest, freeLimit = null }: { onSuggest?: (plan: string | null) => void; freeLimit?: number | null }) {
  const [who, setWho] = useState<Who | null>(null);
  const [need, setNeed] = useState<Need | null>(null);
  const [count, setCount] = useState(200);
  const s = who && need ? suggest(who, need, count, freeLimit) : null;
  const [step, setStep] = useState(0);
  const pct = freeLimit ? Math.min(100, (count / freeLimit) * 100) : 0;
  const steps = [
    { q: "Who is organizing?", a: WHO.find((i) => i.id === who)?.label, open: true },
    { q: "What matters most?", a: NEED.find((i) => i.id === need)?.label, open: !!who },
    { q: "About how many certificates?", a: s ? count.toLocaleString("en-IN") : undefined, open: !!s },
  ];
  return <section className="mt-14 grid overflow-hidden rounded-3xl border bg-card lg:grid-cols-[5fr_7fr]">
    <div className="relative isolate overflow-hidden bg-night p-6 text-night-foreground md:p-10">
      <div className="relative z-10">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4"/>Help me choose</p>
        <h2 className="mt-3 text-3xl font-semibold leading-tight">Not sure which plan fits? Answer three quick questions.</h2>
        <p className="mt-3 text-sm leading-6 text-night-foreground/70">For free or paid events — for any person, institution, NGO or agency that gives certificates.</p>
        <ol className="mt-8 space-y-1">{steps.map((t, i) => <li key={t.q}><button type="button" disabled={!t.open} aria-current={step === i ? "step" : undefined} onClick={() => setStep(i)}
          className={`flex w-full items-center gap-4 rounded-2xl px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ember ${step === i ? "bg-night-foreground/10" : t.open ? "cursor-pointer hover:bg-night-foreground/5" : "opacity-50"}`}>
          <span className={`grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold transition-colors ${t.a ? "border-ember bg-ember text-ember-foreground" : step === i ? "border-ember text-primary" : "border-night-foreground/30"}`}>{t.a ? <Check className="size-4"/> : i + 1}</span>
          <span className="min-w-0"><span className="block text-sm font-medium">{t.q}</span>{t.a && <span className="block truncate text-xs text-night-foreground/65">{t.a}</span>}</span>
        </button></li>)}</ol>
        {(who || need) && <button type="button" onClick={() => { setWho(null); setNeed(null); setCount(200); setStep(0); onSuggest?.(null); }} className="mt-5 inline-flex cursor-pointer items-center gap-1.5 px-3 text-xs font-medium text-night-foreground/70 hover:text-night-foreground"><RotateCcw className="size-3"/>Start over</button>}
      </div>
    </div>
    <div className="flex flex-col justify-center p-6 md:p-10 lg:min-h-[30rem]"><AnimatePresence mode="wait" initial={false}>
      <motion.div key={step} initial={{ opacity: 0, x: 36, filter: "blur(6px)" }} animate={{ opacity: 1, x: 0, filter: "blur(0px)" }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}>
        <h3 className="text-2xl font-semibold">{steps[step]?.q}</h3>
        {step === 0 && <Choice items={WHO} value={who} onChange={(v) => { setWho(v); setStep(1); }}/>}
        {step === 1 && <Choice items={NEED} value={need} onChange={(v) => { setNeed(v); setStep(2); }}/>}
        {step === 2 && <>
          <p className="mt-4 font-display text-5xl font-semibold tabular-nums text-primary">{count.toLocaleString("en-IN")}</p>
          <input type="range" min={20} max={5000} step={20} value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of certificates" className="mt-4 w-full cursor-pointer accent-[var(--primary)]"/>
          {freeLimit != null && <div className="mt-2"><div className="h-2 overflow-hidden rounded-full bg-muted"><div style={{ width: `${pct}%` }} className={`h-full rounded-full transition-[width,background-color] duration-300 ${count > freeLimit ? "bg-ember" : "bg-primary"}`}/></div>
            <p className="mt-1 text-xs text-muted-foreground">{count > freeLimit ? `${(count - freeLimit).toLocaleString("en-IN")} more than the free monthly allowance (${freeLimit.toLocaleString("en-IN")}).` : `Fits inside the free monthly allowance of ${freeLimit.toLocaleString("en-IN")}.`}</p></div>}
          {s && <div key={s.plan} style={{ animation: "placard-drop .55s cubic-bezier(.34,1.56,.64,1) both" }} className="mt-6 rounded-2xl bg-placard p-6 text-placard-foreground" aria-live="polite">
            <p className="text-sm text-placard-foreground/70">Our suggestion</p>
            <p className="mt-1 font-display text-2xl font-semibold text-placard-accent">{s.plan}</p>
            <p className="mt-2 text-sm leading-6">{s.why}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild><a href={s.plan === "Free · Certificate Lite" ? "#certificate-lite" : "#plans"} onClick={() => onSuggest?.(cardFor(s.plan))}>See option</a></Button>
              <Button type="button" variant="outline" className="text-foreground" onClick={downloadProposal}><FileText className="size-4"/>Download proposal</Button>
            </div>
          </div>}
        </>}
      </motion.div></AnimatePresence></div>
  </section>;
}
