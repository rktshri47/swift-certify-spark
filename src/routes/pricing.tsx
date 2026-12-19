import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { useActiveOrgId, PLATFORM_SCOPE } from "@/hooks/use-active-org";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { createFileRoute } from "@tanstack/react-router";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { PlanCards, rupees, type PlanLimits } from "@/components/PlanCards";
import { Check, Minus } from "lucide-react";
import { PlanFinder } from "@/components/PlanFinder";
import { levelHasPapers, PILOT_LEVEL } from "@/lib/event-level";

const n = (v: number | null, suffix: string) => (v == null ? "—" : `${v.toLocaleString("en-IN")} ${suffix}`);
function compareRows(l: PlanLimits): { label: string; values: (string | boolean)[] }[] {
  const lite = "Unlimited · no pass"; const pass = n(l.payPerEvent, "total for the event"); const conference = n(l.conferencePro ?? null, "total for the event");
  return [
    { label: "Price", values: ["₹0", `${rupees(l.pricePayPerEvent)} per event`, `${rupees(l.priceConferencePro)} per event`, `${rupees(l.pricePro)} per year`, "Custom"] },
    { label: "Full events", values: ["One lifetime pilot", "1 pass = 1 event", "1 pass = 1 event", "Unlimited for one year", "Unlimited during plan"] },
    { label: "Certificate Lite batches", values: [lite, lite, lite, lite, lite] },
    { label: "Certificate Lite only · shared monthly allowance", values: [n(l.free, "/ month"), n(l.free, "/ month"), n(l.free, "/ month"), n(l.pro, "/ month"), l.enterprise == null ? "Custom" : n(l.enterprise, "/ month")] },
    { label: "Certificates beyond the allowance", values: ["Wallet credits", "Wallet credits", "Wallet credits", "Wallet credits", "Wallet credits"] },
    { label: "Full event included certificates", values: [n(l.free, "/ month"), pass, conference, n(l.pro, "/ month"), l.enterprise == null ? "Custom" : `${n(l.enterprise, "+ / month")}`] },
    { label: "Public page, registration & online fees", values: ["Pilot event", true, true, true, true] },
    { label: "Phone-scan entry & attendance", values: [true, true, true, true, true] },
    { label: "Call for papers & review", values: [levelHasPapers(PILOT_LEVEL) ? "Pilot event" : false, false, true, true, true] },
    { label: "Souvenir book (uses credits)", values: [levelHasPapers(PILOT_LEVEL) ? "Pilot event" : false, false, true, true, true] },
    { label: "Certificates anyone can check online", values: [true, true, true, true, true] },
    { label: "English + Indian language names", values: [true, true, true, true, true] },
    { label: "AI design helpers (with credits)", values: [true, true, true, true, true] },
    { label: "Remove “Made with CerGeMA” mark", values: [false, true, true, true, true] },
    { label: "Your logo and partner logos", values: [false, true, true, true, true] },
    { label: "Team of coordinators", values: [false, false, false, true, true] },
    { label: "Registration form on your website", values: [false, false, false, true, true] },
    { label: "Saved designs for every department", values: [false, false, false, true, true] },
    { label: "Bonus AI credits", values: [false, false, false, true, true] },
    { label: "Your own web address", values: [false, false, false, false, true] },
    { label: "Dedicated onboarding & support", values: [false, false, false, false, true] },
  ];
}

const FAQ = [
  { q: "Do I need an Event Pass just to issue certificates?", a: "No. Choose Certificate Lite, add names or upload a spreadsheet, and issue verified certificates. Create unlimited batches without an Event Pass. Your applicable monthly free allowance is used first, then wallet credits." },
  { q: "Do Certificate Lite batches get a separate free allowance?", a: "No. Batches share the applicable monthly allowance. If you buy event passes, Certificate Lite still uses the Free plan's monthly allowance, not the certificates that come with a pass." },
  { q: "Which pass should I choose for a full event?", a: "Choose a Standard Event Pass for a workshop, training, fest or sports event that needs a public page, online registration, fee collection and certificates. Choose a Conference Pro Pass when you also need paper submissions, review and a souvenir book. Souvenir compilation and optional AI helpers use credits." },
  { q: "Can I use one pass for many events?", a: "No. One pass is used by one full event. Buy another pass for your next event at any time, or choose Institution Pro to run unlimited events for one year." },
  { q: "I bought Standard. Can I add papers and a souvenir later?", a: "Yes. Upgrade that event to Conference Pro and pay only the difference between the two passes. Everything already in the event stays as it is." },
  { q: "Do participants have to pay?", a: "Never. Registering for an event and downloading your certificate is always free." },
  { q: "Can I start free and upgrade later?", a: "Yes. You keep one account. Upgrade or raise your limit any time — your events and designs stay as they are." },
  { q: "What happens if I use all my included certificates?", a: "Standard and Conference Pro include a total number of certificates for that event, with no monthly reset. Certificate Lite and yearly plans use shared monthly allowances. Top up wallet credits for additional certificates. Nothing already issued is affected." },
  { q: "What are AI credits?", a: "Optional helpers that write certificate text or design borders. They use prepaid credits on any plan." },
  { q: "Do I need to be a college or institution?", a: "No. Anyone organizing an event — a teacher, a club, an NGO or a single person — can start free." },
  { q: "Are certificates still valid if I stop my plan?", a: "Yes. Every certificate already given stays genuine and can be checked online forever." },
  { q: "How do I pay?", a: "Pay easily by UPI, card or net banking. Large institutions can also ask us for an invoice." },
];

export const Route = createFileRoute("/pricing")({
  loader: () => getPublicPlanLimits().catch(() => ({ free: null, payPerEvent: null, conferencePro: null, pro: null, enterprise: null })),
  head: () => ({ meta: [{ title: "Certificate Lite & Event Pricing — CerGeMA" }, { name: "description", content: "Start free with Certificate Lite: monthly free certificates, then credits, no pass needed. Compare Standard and Conference Pro event passes and yearly plans." }, { property: "og:title", content: "Certificate Lite & Event Pricing — CerGeMA" }, { property: "og:description", content: "Just certificates? No Event Pass needed. Compare Certificate Lite, event passes and yearly plans." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://cergema.mangalhands.com/pricing" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://cergema.mangalhands.com/pricing" }] }),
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
    <p className="mt-3 max-w-2xl text-muted-foreground">Just certificates? Start free with Certificate Lite — no Event Pass needed. For a full event, take a Standard Event Pass for registration and online fees, or a Conference Pro Pass when you also need papers and a souvenir book. One pass is for one event.</p>
    <div id="plans" className="mt-10 scroll-mt-24">{org && <p className="mb-4 text-sm text-muted-foreground"><span className="font-medium text-foreground">{org.name}</span> can use Certificate Lite on its current plan. Buy an event pass or choose a yearly plan when needed.</p>}
      <PlanCards limits={limits} suggested={suggested} currentTier={org?.tier ?? null} onUpgrade={() => setUpgrade(true)}/>
      {upgrade && org && <UpgradeDialog org={org} onClose={() => setUpgrade(false)} />}</div>
    <PlanFinder onSuggest={setSuggested} freeLimit={limits.free}/>
    <p className="mt-4 text-xs text-muted-foreground">Optional AI helpers (writing text, designing borders) use prepaid credits on any plan.</p>
    <section className="mt-16"><h2 className="font-display text-2xl font-semibold">Compare plans in detail</h2>
      <div className="mt-6 overflow-x-auto rounded-md border bg-card"><table className="w-full min-w-[860px] text-sm">
        <thead><tr className="border-b bg-muted/50 text-left">{["", "Free · Certificate Lite", "Standard Event Pass", "Conference Pro Pass", "Institution Pro", "Enterprise"].map((h) => <th key={h} className="p-4 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{compareRows(limits).map((r) => <tr key={r.label} className="border-b last:border-0">
          <td className="p-4 font-medium">{r.label}</td>
          {r.values.map((v, i) => <td key={i} className="p-4 text-muted-foreground">{v === true ? <Check className="size-4 text-primary" aria-label="Included"/> : v === false ? <Minus className="size-4" aria-label="Not included"/> : v}</td>)}
        </tr>)}</tbody>
      </table></div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">Standard and Conference Pro each include a total certificate allowance for one event, not per month. Certificate Lite and yearly-plan monthly allowances are shared, not renewed for each batch. Certificate Lite is available on every plan; it is not a separate paid plan. A full event uses your lifetime pilot, one event pass or a running yearly plan. The pilot event is a Standard event.</p>
    </section>
    <section className="mt-16 max-w-3xl"><h2 className="font-display text-2xl font-semibold">Common questions</h2>
      <div className="mt-6 divide-y rounded-md border bg-card">{FAQ.map((f) => <div key={f.q} className="p-5"><h3 className="font-semibold">{f.q}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{f.a}</p></div>)}</div>
    </section>
  </main><MobileBar/></div>;
}
