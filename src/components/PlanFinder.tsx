import { useState } from "react";
import { Sparkles, FileText } from "lucide-react";

const WHO = [
  { id: "solo", label: "A single event or small group", hint: "Workshop, webinar, club or community event" },
  { id: "org", label: "An organization or agency", hint: "Conference, fest, NGO drive or corporate training" },
  { id: "yearly", label: "Many events through the year", hint: "Several departments or a regular training calendar" },
] as const;
const NEED = [
  { id: "basic", label: "Registration and instant certificates", hint: "Free or paid event" },
  { id: "brand", label: "My logo, no watermark, Hindi + English", hint: "Bilingual certificates in your branding" },
  { id: "papers", label: "Certificates + papers & souvenir book", hint: "Online abstracts and a print-ready book in one click" },
] as const;

type Who = (typeof WHO)[number]["id"];
type Need = (typeof NEED)[number]["id"];

function suggest(w: Who, n: Need) {
  if (w === "yearly") return { plan: "Institution Pro", why: "One yearly plan covers every department and event, with a team of coordinators, saved designs and bonus AI credits." };
  if (n === "basic" && w === "solo") return { plan: "Free", why: "Start today at no cost. Registration, phone-scan entry and verifiable certificates are all included." };
  if (n === "basic") return { plan: "Free (upgrade any time)", why: "Begin free. When you want your own logo or a bigger event, move to Pay per event in one click." };
  return { plan: "Pay per event", why: n === "papers" ? "Pay once for this event: your logo, bilingual certificates, online abstracts and a one-click souvenir book." : "Pay once for this event: your logo and partner logos, no watermark, and Hindi + English certificates." };
}

function Choice<T extends string>({ items, value, onChange }: { items: readonly { id: T; label: string; hint: string }[]; value: T | null; onChange: (v: T) => void }) {
  return <div className="mt-3 grid gap-2 md:grid-cols-3">{items.map((i) => (
    <button key={i.id} type="button" onClick={() => onChange(i.id)} aria-pressed={value === i.id}
      className={`rounded-md border p-4 text-left transition ${value === i.id ? "border-primary bg-primary/10" : "bg-card hover:border-primary/50"}`}>
      <span className="block font-semibold">{i.label}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{i.hint}</span>
    </button>))}</div>;
}

function downloadProposal() {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  f.src = "/proposal?print=1";
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 120000);
}

export function PlanFinder({ onSuggest }: { onSuggest?: (plan: string | null) => void }) {
  const [who, setWho] = useState<Who | null>(null);
  const [need, setNeed] = useState<Need | null>(null);
  const s = who && need ? suggest(who, need) : null;
  return <section className="mt-10 rounded-lg border-2 border-primary/30 bg-primary/5 p-5 md:p-8">
    <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4"/>Help me choose</p>
    <h2 className="mt-1 font-display text-2xl font-semibold">Not sure which plan fits? Answer two quick questions.</h2>
    <p className="mt-1 text-sm text-muted-foreground">For free or paid events — for any person, institution, NGO or agency that gives certificates.</p>
    <h3 className="mt-6 text-sm font-semibold">1. Who is organizing?</h3>
    <Choice items={WHO} value={who} onChange={setWho}/>
    <h3 className="mt-6 text-sm font-semibold">2. What matters most?</h3>
    <Choice items={NEED} value={need} onChange={setNeed}/>
    {s && <div className="mt-6 rounded-md border bg-card p-5" aria-live="polite">
      <p className="text-xs uppercase text-muted-foreground">Our suggestion</p>
      <p className="mt-1 font-display text-xl font-semibold text-primary">{s.plan}</p>
      <p className="mt-1 text-sm">{s.why}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href="#plans" onClick={() => onSuggest?.(s.plan.startsWith("Free") ? "Free" : s.plan)} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">See this plan</a>
        <button type="button" onClick={downloadProposal} className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold"><FileText className="size-4"/>Download 1-page proposal (PDF)</button>
      </div>
    </div>}
  </section>;
}
