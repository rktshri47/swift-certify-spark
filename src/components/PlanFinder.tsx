import { useState } from "react";
import { Sparkles, FileText, Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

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

function Choice<T extends string>({ items, value, onChange }: { items: readonly { id: T; label: string; hint: string }[]; value: T | null; onChange: (v: T) => void }) {
  return <div className="mt-3 grid gap-2 md:grid-cols-2">{items.map((i) => (
    <Button variant="outline" key={i.id} type="button" onClick={() => onChange(i.id)} aria-pressed={value === i.id}
      className={`h-auto flex-col items-start whitespace-normal rounded-md border p-4 text-left transition duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${value === i.id ? "border-primary bg-primary/10 shadow-md" : "bg-card hover:border-primary/50"}`}>
      <span className="block font-semibold">{i.label}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{i.hint}</span>
    </Button>))}</div>;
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
  const done = [who, need].filter(Boolean).length;
  const pct = freeLimit ? Math.min(100, (count / freeLimit) * 100) : 0;
  return <section className="mt-10 border-y border-primary/30 py-6 md:py-8">
    <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4"/>Help me choose</p>
    <h2 className="mt-1 font-display text-2xl font-semibold">Not sure which plan fits? Answer two quick questions.</h2>
    <p className="mt-1 text-sm text-muted-foreground">For free or paid events — for any person, institution, NGO or agency that gives certificates.</p>
    <div className="mt-5 flex items-center gap-2" role="progressbar" aria-valuemin={0} aria-valuemax={2} aria-valuenow={done} aria-label="Questions answered">
      {[0, 1].map((i) => <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className={`block h-full rounded-full bg-primary transition-all duration-700 ease-out ${done > i ? "w-full" : "w-0"}`}/></span>)}
      <span className="text-xs text-muted-foreground">{done}/2</span>
      {(who || need) && <button type="button" onClick={() => { setWho(null); setNeed(null); setCount(200); onSuggest?.(null); }} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"><RotateCcw className="size-3"/>Start over</button>}
    </div>
    <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold">1. Who is organizing?{who && <Check className="size-4 text-primary"/>}</h3>
    <Choice items={WHO} value={who} onChange={setWho}/>
    <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold">2. What matters most?{need && <Check className="size-4 text-primary"/>}</h3>
    <Choice items={NEED} value={need} onChange={setNeed}/>
    <h3 className="mt-6 text-sm font-semibold">3. About how many certificates? <span className="font-display text-base text-primary">{count.toLocaleString("en-IN")}</span></h3>
    <input type="range" min={20} max={5000} step={20} value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of certificates" className="mt-3 w-full accent-[var(--primary)]"/>
    {freeLimit != null && <div className="mt-2"><div className="h-2 overflow-hidden rounded-full bg-muted"><div style={{ width: `${pct}%` }} className={`h-full rounded-full transition-[width,background-color] duration-300 ${count > freeLimit ? "bg-accent" : "bg-primary"}`}/></div>
      <p className="mt-1 text-xs text-muted-foreground">{count > freeLimit ? `${(count - freeLimit).toLocaleString("en-IN")} more than the free monthly allowance (${freeLimit.toLocaleString("en-IN")}).` : `Fits inside the free monthly allowance of ${freeLimit.toLocaleString("en-IN")}.`}</p></div>}
    {s && <div key={s.plan} style={{ animation: "placard-drop .55s cubic-bezier(.34,1.56,.64,1) both" }} className="mt-6 rounded-md border-2 border-primary/40 bg-card p-5 shadow-lg" aria-live="polite">
      <p className="text-xs uppercase text-muted-foreground">Our suggestion</p>
      <p className="mt-1 font-display text-xl font-semibold text-primary">{s.plan}</p>
      <p className="mt-1 text-sm">{s.why}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild><a href={s.plan === "Free · Certificate Lite" ? "#certificate-lite" : "#plans"} onClick={() => onSuggest?.(s.plan.startsWith("Free") ? "Free" : s.plan)}>See option</a></Button>
        <Button type="button" variant="outline" onClick={downloadProposal}><FileText className="size-4"/>Download proposal</Button>
      </div>
    </div>}
  </section>;
}
