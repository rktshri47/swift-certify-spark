import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PASS_LABEL } from "@/lib/event-level";

export type PlanLimits = { free: number | null; payPerEvent: number | null; conferencePro?: number | null; pro: number | null; enterprise: number | null; pricePayPerEvent?: number | null; priceConferencePro?: number | null; pricePro?: number | null };
const fmt = (n: number | null) => (n == null ? null : n.toLocaleString("en-IN"));
export const rupees = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`);

const TIER_RANK: Record<string, number> = { free_community: 0, pay_per_event: 1, institutional_pro: 2, enterprise: 3 };

/** currentTier: the signed-in user's active organization plan; onUpgrade opens the in-app upgrade window. Both passes sit at rank 1: they are bought per event, never "the plan you are on". */
export function PlanCards({ limits, suggested, currentTier, onUpgrade }: { limits: PlanLimits; suggested?: string | null; currentTier?: string | null; onUpgrade?: () => void }) {
  const current = currentTier ? TIER_RANK[currentTier] ?? 0 : null;
  const passLimit = fmt(limits.payPerEvent) && `Total ${fmt(limits.payPerEvent)} certificates for the event`;
  const conferenceLimit = fmt(limits.conferencePro ?? null) && `Total ${fmt(limits.conferencePro ?? null)} certificates for the event`;
  const plans = [
    { name: "Free", rank: 0, price: "₹0", per: "forever", for: "Sports, awards, training & completed programmes", limit: fmt(limits.free) && `${fmt(limits.free)} certificates every month`,
      items: ["Unlimited Certificate Lite batches · no pass", "Add names or upload a spreadsheet", "Free allowance first, then wallet credits", "One lifetime pilot full event", "Easy certificate designer", "Gate entry with phone scan", "Small “Made with CerGeMA” mark"], cta: "Start free", highlight: false },
    { name: PASS_LABEL.standard, rank: 1, price: rupees(limits.pricePayPerEvent), per: "per event", for: "Workshops, training, fests & sports events", limit: passLimit,
      items: ["1 pass = 1 full event", "Public page & online registration", "Online fee collection", "Gate entry & attendance", "No CerGeMA mark · your logos", "Up to 3 signatures"], cta: "Plan event", highlight: false },
    { name: PASS_LABEL.conference_pro, rank: 1, price: rupees(limits.priceConferencePro), per: "per event", for: "Seminars & conferences with research papers", limit: conferenceLimit,
      items: ["1 pass = 1 full event", "Everything in Standard", "Call for papers & review", "Print-ready souvenir book (credits)", "Upgrade a Standard event by paying only the difference"], cta: "Plan event", highlight: false },
    { name: "Institution Pro", rank: 2, price: rupees(limits.pricePro), per: "per year", for: "Colleges and schools running many events", limit: fmt(limits.pro) && `${fmt(limits.pro)} certificates every month`,
      items: ["Unlimited events for one year", "Papers & souvenir in every event", "Team of coordinators", "Registration form on your own website", "Saved designs for every department", "Bonus AI credits"], cta: "Choose Pro", highlight: true },
    { name: "Enterprise", rank: 3, price: "Custom", per: "yearly agreement", for: "Universities, government and large networks", limit: fmt(limits.enterprise) && `${fmt(limits.enterprise)}+ certificates every month`,
      items: ["Everything in Pro", "Your own web address", "Dedicated onboarding & support", "Custom limits"], cta: "Talk to us", highlight: false },
  ];
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{plans.map((p) => <div key={p.name} id={p.name === "Free" ? "certificate-lite" : undefined} className={`flex scroll-mt-24 flex-col rounded-md border bg-card p-5 transition ${suggested === p.name ? "border-accent bg-accent/10 shadow-2xl ring-4 ring-accent scale-[1.02]" : p.highlight && !suggested ? "border-primary shadow-xl ring-1 ring-primary" : suggested ? "opacity-80" : ""}`}>
    {current === p.rank && p.rank !== 1 ? <Badge className="mb-3 w-fit" variant="secondary">You are on this plan</Badge> : suggested === p.name ? <Badge className="mb-3 w-fit bg-accent text-accent-foreground">Suggested for you</Badge> : p.highlight && <Badge className="mb-3 w-fit">Most popular</Badge>}
    <h3 className="text-lg font-semibold">{p.name === "Free" ? "Free · Certificate Lite" : p.name}</h3>
    <p className="mt-1 text-sm text-muted-foreground">{p.for}</p>
    <p className="mt-4"><span className="font-display text-3xl font-semibold">{p.price}</span> <span className="text-sm text-muted-foreground">{p.per}</span></p>
    {p.limit && <p className="mt-3 rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">{p.limit}</p>}
    <ul className="mt-4 flex-1 space-y-2 text-sm">{p.items.map((it) => <li key={it} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary"/>{it}</li>)}</ul>
    {(() => {
      const rank = p.rank;
      if (current != null && rank === current && rank !== 1) return <Button className="mt-6" variant="secondary" disabled>Your current plan</Button>;
      if (current != null && rank < current) return <Button className="mt-6" variant="ghost" disabled>Included in your plan</Button>;
      if (current != null && rank < 3 && onUpgrade) return <Button className="mt-6" variant={p.highlight ? "default" : "outline"} onClick={onUpgrade}>{rank === 1 ? "Buy pass" : "Choose Pro"}</Button>;
      return <Button asChild className="mt-6" variant={p.highlight ? "default" : "outline"}><Link to={p.name === "Free" ? "/auth" : p.name === "Enterprise" ? "/enterprise" : "/dashboard"}>{p.cta}</Link></Button>;
    })()}
  </div>)}</div>;
}
