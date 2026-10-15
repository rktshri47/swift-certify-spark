import { createFileRoute } from "@tanstack/react-router";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { PlanCards } from "@/components/PlanCards";

const FAQ = [
  { q: "Do participants have to pay?", a: "Never. Registering for an event and downloading your certificate is always free." },
  { q: "Can I start free and upgrade later?", a: "Yes. You keep one account. Upgrade or raise your limit any time — your events and designs stay as they are." },
  { q: "What happens if I reach my monthly limit?", a: "You can top up, pay for a single event, or move to a bigger plan. Nothing already issued is affected." },
  { q: "What are AI credits?", a: "Optional helpers that write certificate text or design borders. They use prepaid credits on any plan." },
];

export const Route = createFileRoute("/pricing")({
  loader: () => getPublicPlanLimits().catch(() => ({ free: null, payPerEvent: null, pro: null, enterprise: null })),
  head: () => ({ meta: [{ title: "Pricing — CerGeMA" }, { name: "description", content: "Simple plans for colleges, NGOs and organizers. Start free, pay per event, or go yearly." }, { property: "og:title", content: "Pricing — CerGeMA" }, { property: "og:description", content: "Start free. Pay per event or choose a yearly plan for your institution." }, { property: "og:type", content: "website" }, { property: "og:url", content: "https://cergema.mangalhands.com/pricing" }, { name: "twitter:card", content: "summary_large_image" }], links: [{ rel: "canonical", href: "https://cergema.mangalhands.com/pricing" }] }),
  component: PricingPage,
});

function PricingPage() {
  const limits = Route.useLoaderData();
  return <div className="min-h-screen bg-background pb-20 md:pb-0"><PublicHeader/><main className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
    <p className="text-sm font-semibold uppercase text-primary">Pricing</p>
    <h1 className="mt-2 font-display text-4xl font-semibold">Start free. Grow when you need to.</h1>
    <p className="mt-3 max-w-2xl text-muted-foreground">One account for everything. Attending an event and downloading your certificate is always free.</p>
    <div className="mt-10"><PlanCards limits={limits}/></div>
    <p className="mt-4 text-xs text-muted-foreground">Optional AI helpers (writing text, designing borders) use prepaid credits on any plan.</p>
    <section className="mt-16 max-w-3xl"><h2 className="font-display text-2xl font-semibold">Common questions</h2>
      <div className="mt-6 divide-y rounded-md border bg-card">{FAQ.map((f) => <div key={f.q} className="p-5"><h3 className="font-semibold">{f.q}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{f.a}</p></div>)}</div>
    </section>
  </main><MobileBar/></div>;
}
