import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { useActiveOrgId, PLATFORM_SCOPE } from "@/hooks/use-active-org";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { createFileRoute } from "@tanstack/react-router";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { PageHero } from "@/components/PageHero";
import { SiteFooter } from "@/components/home/SiteFooter";
import { BlurWords } from "@/components/motion";
import { MobileBar } from "@/components/MobileBar";
import { PlanCards, rupees, type PlanLimits } from "@/components/PlanCards";
import { Check, Minus } from "@/components/icons";
import { Faq } from "@/components/home/Faq";
import { FAQ } from "@/lib/faq";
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
  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><PageHero eyebrow="Pricing" title="Start free." accent="Grow when you need to.">Just certificates? Start free with Certificate Lite — no Event Pass needed. For a full event, take a Standard Event Pass for registration and online fees, or a Conference Pro Pass when you also need papers and a souvenir book. One pass is for one event.</PageHero><main className="mx-auto max-w-7xl px-4 pb-16 md:px-8 md:pb-24">
    <div id="plans" className="mt-10 scroll-mt-24">{org && <p className="mb-4 text-sm text-muted-foreground"><span className="font-medium text-foreground">{org.name}</span> can use Certificate Lite on its current plan. Buy an event pass or choose a yearly plan when needed.</p>}
      <PlanCards limits={limits} suggested={suggested} currentTier={org?.tier ?? null} onUpgrade={() => setUpgrade(true)}/>
      {upgrade && org && <UpgradeDialog org={org} onClose={() => setUpgrade(false)} />}</div>
    <PlanFinder onSuggest={setSuggested} freeLimit={limits.free}/>
    <p className="mt-4 text-xs text-muted-foreground">Optional AI helpers (writing text, designing borders) use prepaid credits on any plan.</p>
    <section className="mt-16"><h2 className="text-3xl font-semibold md:text-4xl"><BlurWords text="Compare plans" accent="in detail" accentClass="text-primary"/></h2>
      <div className="mt-6 overflow-x-auto rounded-2xl border bg-card"><table className="w-full min-w-[860px] text-sm">
        <thead><tr className="border-b bg-muted/50 text-left">{["", "Free · Certificate Lite", "Standard Event Pass", "Conference Pro Pass", "Institution Pro", "Enterprise"].map((h) => <th key={h} className="p-4 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{compareRows(limits).map((r) => <tr key={r.label} className="border-b last:border-0">
          <td className="p-4 font-medium">{r.label}</td>
          {r.values.map((v, i) => <td key={i} className="p-4 text-muted-foreground">{v === true ? <Check className="size-4 text-primary" aria-label="Included"/> : v === false ? <Minus className="size-4" aria-label="Not included"/> : v}</td>)}
        </tr>)}</tbody>
      </table></div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">Standard and Conference Pro each include a total certificate allowance for one event, not per month. Certificate Lite and yearly-plan monthly allowances are shared, not renewed for each batch. Certificate Lite is available on every plan; it is not a separate paid plan. A full event uses your lifetime pilot, one event pass or a running yearly plan. The pilot event is a Standard event.</p>
    </section>
    <div className="mt-24"><Faq items={FAQ}/></div>
  </main><div className="px-2 md:pb-2"><SiteFooter/></div><MobileBar/></div>;
}
