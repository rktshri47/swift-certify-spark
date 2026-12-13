import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { useActiveOrgId, PLATFORM_SCOPE } from "@/hooks/use-active-org";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { PlanCards, rupees, type PlanLimits } from "@/components/PlanCards";
import { Award, ArrowRight, Check, Minus } from "lucide-react";
import { PlanFinder } from "@/components/PlanFinder";
import { Button } from "@/components/ui/button";

const n = (v: number | null, suffix: string) => (v == null ? "—" : `${v.toLocaleString("en-IN")} ${suffix}`);
function compareRows(l: PlanLimits): { label: string; values: (string | boolean)[] }[] {
  return [
    { label: "Certificate Lite batches", values: ["Unlimited · no pass", "Unlimited · no pass", "Unlimited · no pass", "Unlimited · no pass"] },
    { label: "Certificate Lite free allowance", values: [n(l.free, "/ month"), n(l.free, "/ month"), n(l.pro, "/ month"), l.enterprise == null ? "Custom" : n(l.enterprise, "/ month")] },
    { label: "Certificates beyond the allowance", values: ["Wallet credits", "Wallet credits", "Wallet credits", "Wallet credits"] },
    { label: "Full event free certificates", values: [n(l.free, "/ month"), n(l.payPerEvent, "for the event"), n(l.pro, "/ month"), l.enterprise == null ? "Custom" : `${n(l.enterprise, "+ / month")}`] },
    { label: "Price", values: ["₹0", `${rupees(l.pricePayPerEvent)} per event`, `${rupees(l.pricePro)} per year`, "Custom"] },
    { label: "Full events", values: ["One lifetime pilot", "One per pass", "Unlimited during plan", "Unlimited during plan"] },
    { label: "Online registration & phone-scan entry", values: [true, true, true, true] },
    { label: "Certificates anyone can check online", values: [true, true, true, true] },
    { label: "English + Indian language names", values: [true, true, true, true] },
    { label: "AI design helpers (with credits)", values: [true, true, true, true] },
    { label: "Remove “Made with CerGeMA” mark", values: [false, true, true, true] },
    { label: "Your logo and partner logos", values: [false, true, true, true] },
    { label: "Team of coordinators", values: [false, false, true, true] },
    { label: "Registration form on your website", values: [false, false, true, true] },
    { label: "Saved designs for every department", values: [false, false, true, true] },
    { label: "Bonus AI credits", values: [false, false, true, true] },
    { label: "Your own web address", values: [false, false, false, true] },
    { label: "Dedicated onboarding & support", values: [false, false, false, true] },
  ];
}

const FAQ = [
  { q: "Do I need an Event Pass just to issue certificates?", a: "No. Choose Certificate Lite, add names or upload a spreadsheet, and issue verified certificates. Create unlimited batches without an Event Pass. Your applicable monthly free allowance is used first, then wallet credits." },
  { q: "Do Certificate Lite batches get a separate free allowance?", a: "No. Batches share the applicable monthly allowance. On Pay per event, Certificate Lite uses the Free plan's monthly allowance, not the certificates included with a Full Event Pass." },
  { q: "When should I choose a Full Event Pass?", a: "Choose a full event when you need a public page, online registration, fee collection or paper submissions and a souvenir book. Each pass covers one full event; you can buy another without upgrading to Pro. Souvenir compilation and optional AI helpers use credits." },
  { q: "Do participants have to pay?", a: "Never. Registering for an event and downloading your certificate is always free." },
  { q: "Can I start free and upgrade later?", a: "Yes. You keep one account. Upgrade or raise your limit any time — your events and designs stay as they are." },
  { q: "What happens if I reach my monthly limit?", a: "You can top up, pay for a single event, or move to a bigger plan. Nothing already issued is affected." },
  { q: "What are AI credits?", a: "Optional helpers that write certificate text or design borders. They use prepaid credits on any plan." },
  { q: "Do I need to be a college or institution?", a: "No. Anyone organizing an event — a teacher, a club, an NGO or a single person — can start free." },
  { q: "Are certificates still valid if I stop my plan?", a: "Yes. Every certificate already given stays genuine and can be checked online forever." },
  { q: "How do I pay?", a: "Pay easily by UPI, card or net banking. Large institutions can also ask us for an invoice." },
];

export const Route = createFileRoute("/pricing")({
  loader: () => getPublicPlanLimits().catch(() => ({ free: null, payPerEvent: null, pro: null, enterprise: null })),
  head: () => ({ meta: [{ title: "Certificate Lite & Event Pricing — CerGeMA" }, { name: "description", content: "Start free with Certificate Lite: monthly free certificates, then credits, no Event Pass. Compare Full Event Pass and yearly plans." }, { property: "og:title", content: "Certificate Lite & Event Pricing — CerGeMA" }, { property: "og:description", content: "Just certificates? No Event Pass needed. Compare Certificate Lite, Full Event Pass and yearly plans." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://cergema.mangalhands.com/pricing" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://cergema.mangalhands.com/pricing" }] }),
  component: PricingPage,
});

function PricingPage() {
  const limits = Route.useLoaderData();
  const [suggested, setSuggested] = useState<string | null>(null);
  const [activeOrg] = useActiveOrgId();
  const [org, setOrg] = useState<{ id: string; name: string; tier: string } | null>(null);
  const [upgrade, setUpgrade] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      try {
        const r = await getOrgOverview({ data: { organizationId: activeOrg && activeOrg !== PLATFORM_SCOPE ? activeOrg : null } });
        if (live && r?.org) setOrg({ id: r.org.id, name: r.org.name, tier: r.org.tier });
      } catch { /* signed-in user without a workspace sees the public plans */ }
    });
    return () => { live = false; };
  }, [activeOrg]);
  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><main className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
    <p className="text-sm font-semibold uppercase text-primary">Pricing</p>
    <h1 className="mt-2 font-display text-4xl font-semibold">Start free. Grow when you need to.</h1>
    <p className="mt-3 max-w-2xl text-muted-foreground">Just certificates or a full event? Choose what you need — no Event Pass is required for Certificate Lite.</p>
    <section id="certificate-lite" className="mt-8 scroll-mt-24 border-y border-primary/30 bg-primary/5 px-4 py-6 md:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 max-w-2xl"><h2 className="flex items-center gap-2 font-display text-2xl font-semibold"><Award className="size-6 shrink-0 text-primary"/>Certificate Lite</h2>
          <p className="mt-1 text-sm font-medium text-primary">Free to start · No Event Pass</p>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Add names or upload a spreadsheet and issue verified certificates for sports, awards, training or completed programmes. Create unlimited batches without online registration or a public page.</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Monthly free certificates first, then wallet credits. On Pay per event, Certificate Lite uses the Free monthly allowance{limits.free != null ? ` (${limits.free.toLocaleString("en-IN")} certificates)` : ""}, shared by all your batches — not your Event Pass allowance.</p>
        </div>
        <Button asChild className="w-fit shrink-0"><Link to={org ? "/dashboard" : "/auth"}>Start Lite<ArrowRight/></Link></Button>
      </div>
    </section>
    <div id="plans" className="mt-10 scroll-mt-24">{org && <p className="mb-4 text-sm text-muted-foreground"><span className="font-medium text-foreground">{org.name}</span> can use Certificate Lite on its current plan. Buy a Full Event Pass or choose a yearly plan when needed.</p>}
      <PlanCards limits={limits} suggested={suggested} currentTier={org?.tier ?? null} onUpgrade={() => setUpgrade(true)}/>
      {upgrade && org && <UpgradeDialog org={org} onClose={() => setUpgrade(false)} />}</div>
    <PlanFinder onSuggest={setSuggested}/>
    <p className="mt-4 text-xs text-muted-foreground">Optional AI helpers (writing text, designing borders) use prepaid credits on any plan.</p>
    <section className="mt-16"><h2 className="font-display text-2xl font-semibold">Compare plans in detail</h2>
      <div className="mt-6 overflow-x-auto rounded-md border bg-card"><table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b bg-muted/50 text-left">{["", "Free", "Full Event Pass", "Institution Pro", "Enterprise"].map((h) => <th key={h} className="p-4 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{compareRows(limits).map((r) => <tr key={r.label} className="border-b last:border-0">
          <td className="p-4 font-medium">{r.label}</td>
          {r.values.map((v, i) => <td key={i} className="p-4 text-muted-foreground">{v === true ? <Check className="size-4 text-primary" aria-label="Included"/> : v === false ? <Minus className="size-4" aria-label="Not included"/> : v}</td>)}
        </tr>)}</tbody>
      </table></div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">Monthly allowances are shared, not renewed for each batch. Certificate Lite is available on every plan; it is not a separate paid plan. A full event uses your lifetime pilot, an Event Pass or an eligible yearly plan.</p>
    </section>
    <section className="mt-16 max-w-3xl"><h2 className="font-display text-2xl font-semibold">Common questions</h2>
      <div className="mt-6 divide-y rounded-md border bg-card">{FAQ.map((f) => <div key={f.q} className="p-5"><h3 className="font-semibold">{f.q}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{f.a}</p></div>)}</div>
    </section>
  </main><MobileBar/></div>;
}
