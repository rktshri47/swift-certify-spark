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

const n = (v: number | null, suffix: string) => (v == null ? "—" : `${v.toLocaleString("en-IN")} ${suffix}`);
function compareRows(l: PlanLimits): { label: string; values: (string | boolean)[] }[] {
  return [
    { label: "Free certificates", values: [n(l.free, "/ month"), n(l.payPerEvent, "for the event"), n(l.pro, "/ month"), l.enterprise == null ? "Custom" : `${n(l.enterprise, "+ / month")}`] },
    { label: "Price", values: ["₹0", `${rupees(l.pricePayPerEvent)} per event`, `${rupees(l.pricePro)} per year`, "Custom"] },
    { label: "Number of events", values: ["Unlimited", "One", "Unlimited", "Unlimited"] },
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
  head: () => ({ meta: [{ title: "Pricing — CerGeMA" }, { name: "description", content: "Simple plans for colleges, NGOs and organizers. Start free, pay per event, or go yearly." }, { property: "og:title", content: "Pricing — CerGeMA" }, { property: "og:description", content: "Start free. Pay per event or choose a yearly plan for your institution." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://cergema.mangalhands.com/pricing" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://cergema.mangalhands.com/pricing" }] }),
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
    <p className="mt-3 max-w-2xl text-muted-foreground">One account for everything. Attending an event and downloading your certificate is always free.</p>
    <div id="plans" className="mt-10 scroll-mt-24">{org && <p className="mb-4 rounded-md border bg-card p-3 text-sm"><span className="font-medium">{org.name}</span> is on its current plan below. Choose a bigger plan to grow.</p>}
      <PlanCards limits={limits} suggested={suggested} currentTier={org?.tier ?? null} onUpgrade={() => setUpgrade(true)}/>
      {upgrade && org && <UpgradeDialog org={org} onClose={() => setUpgrade(false)} />}</div>
    <PlanFinder onSuggest={setSuggested}/>
    <p className="mt-4 text-xs text-muted-foreground">Optional AI helpers (writing text, designing borders) use prepaid credits on any plan.</p>
    <section className="mt-16"><h2 className="font-display text-2xl font-semibold">Compare plans in detail</h2>
      <div className="mt-6 overflow-x-auto rounded-md border bg-card"><table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b bg-muted/50 text-left">{["", "Free", "Pay per event", "Institution Pro", "Enterprise"].map((h) => <th key={h} className="p-4 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{compareRows(limits).map((r) => <tr key={r.label} className="border-b last:border-0">
          <td className="p-4 font-medium">{r.label}</td>
          {r.values.map((v, i) => <td key={i} className="p-4 text-muted-foreground">{v === true ? <Check className="size-4 text-primary" aria-label="Included"/> : v === false ? <Minus className="size-4" aria-label="Not included"/> : v}</td>)}
        </tr>)}</tbody>
      </table></div>
    </section>
    <section className="mt-16 max-w-3xl"><h2 className="font-display text-2xl font-semibold">Common questions</h2>
      <div className="mt-6 divide-y rounded-md border bg-card">{FAQ.map((f) => <div key={f.q} className="p-5"><h3 className="font-semibold">{f.q}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{f.a}</p></div>)}</div>
    </section>
  </main><MobileBar/></div>;
}
