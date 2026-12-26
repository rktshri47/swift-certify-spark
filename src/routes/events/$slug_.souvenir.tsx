import { createFileRoute, Link } from "@tanstack/react-router";
import { ClientOnly } from "@tanstack/react-router";
import { ArrowLeft } from "@/components/icons";
import { PublicHeader } from "@/components/PublicHeader";
import type { SouvenirSnapshot } from "@/components/SouvenirBook";
import { lazyPanel } from "@/components/lazy-panel";
import { getPublicSouvenir } from "@/lib/souvenir.functions";

const SouvenirBook = lazyPanel(() => import("@/components/SouvenirBook").then((m) => m.SouvenirBook));

export const Route = createFileRoute("/events/$slug_/souvenir")({
  loader: ({ params }) => getPublicSouvenir({ data: { slug: params.slug } }),
  head: ({ loaderData }) => {
    const ev = loaderData?.snapshot.event;
    const t = ev ? `${loaderData.snapshot.config.title || "Souvenir"} · ${ev.title}` : "E-souvenir | CerGeMA";
    const d = ev ? `Read the souvenir and book of abstracts of ${ev.title} by ${ev.organizationName}.` : "Read the event souvenir online.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "book" }, { name: "twitter:card", content: "summary" }] };
  },
  component: SouvenirPage,
});

function SouvenirPage() {
  const data = Route.useLoaderData(); const { slug } = Route.useParams();
  return <div className="min-h-screen bg-muted"><PublicHeader /><main className="mx-auto max-w-5xl px-4 py-6">
    <Link to="/events/$slug" params={{ slug }} className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Back to event</Link>
    {!data ? <p className="mt-6 rounded-2xl border bg-card p-4 text-sm">The souvenir for this event is not published yet.</p> : <>
      <h1 className="mt-3 font-display text-3xl font-semibold">{data.snapshot.config.title || "Souvenir & Book of Abstracts"}</h1>
      <p className="mb-5 text-muted-foreground">{data.snapshot.event.title} · {data.snapshot.event.organizationName}</p>
      <ClientOnly fallback={<p className="text-sm text-muted-foreground">Opening the book…</p>}>
        <SouvenirBook snapshot={data.snapshot as SouvenirSnapshot} urls={data.urls} fileName={`${slug}-souvenir.pdf`} />
      </ClientOnly>
    </>}
  </main></div>;
}
