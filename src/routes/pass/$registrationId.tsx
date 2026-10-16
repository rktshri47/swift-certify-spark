import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Printer, Share2 } from "lucide-react";
import { getEntryPass } from "@/lib/pass.functions";
import { EntryPassCard } from "@/components/EntryPassCard";
import { Button } from "@/components/ui/button";

const passQuery = (id: string) => queryOptions({ queryKey: ["entry-pass", id], queryFn: () => getEntryPass({ data: { id } }) });

export const Route = createFileRoute("/pass/$registrationId")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(passQuery(params.registrationId)),
  head: ({ loaderData }) => ({ meta: [
    { title: loaderData ? `Entry pass — ${loaderData.eventTitle} | CerGeMA` : "Entry pass | CerGeMA" },
    { name: "description", content: "Your entry pass with QR code. Show it at the gate." },
    { property: "og:title", content: loaderData ? `Entry pass — ${loaderData.eventTitle}` : "CerGeMA entry pass" },
    { property: "og:description", content: "Show this entry pass at the gate to check in." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PassPage,
});

function PassPage() {
  const { registrationId } = Route.useParams();
  const { data } = useSuspenseQuery(passQuery(registrationId));
  if (!data) return <main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-2xl font-semibold">Pass not found</h1><p className="mt-2 text-sm text-muted-foreground">Please check your Registration ID.</p><Button asChild className="mt-6"><Link to="/events">See events</Link></Button></main>;
  async function share() {
    const url = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: "My entry pass", url }); } catch { /* cancelled */ } }
    else await navigator.clipboard.writeText(url).catch(() => undefined);
  }
  return <main className="min-h-screen bg-muted/40 px-4 py-8">
    <EntryPassCard pass={data} />
    <div className="mx-auto mt-5 flex max-w-sm gap-2 print:hidden">
      <Button className="flex-1" onClick={() => window.print()}><Printer />Save / Print</Button>
      <Button className="flex-1" variant="outline" onClick={() => void share()}><Share2 />Share</Button>
    </div>
    <p className="mx-auto mt-3 max-w-sm text-center text-xs text-muted-foreground print:hidden">Tip: keep this page saved on your phone. It works even with a screenshot.</p>
  </main>;
}
