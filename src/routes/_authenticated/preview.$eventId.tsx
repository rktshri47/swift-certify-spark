import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "@/components/icons";
import { EventPageView } from "@/components/EventPageView";
import { Button } from "@/components/ui/button";
import { getEventPreview } from "@/lib/staff-data.functions";

export const Route = createFileRoute("/_authenticated/preview/$eventId")({
  head: () => ({ meta: [
    { title: "Page preview | CerGeMA" },
    { name: "description", content: "See how your event page will look before you publish it." },
    { property: "og:title", content: "Page preview | CerGeMA" },
    { property: "og:description", content: "See how your event page will look before you publish it." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PreviewPage,
});

function PreviewPage() {
  const { eventId } = Route.useParams();
  const load = useServerFn(getEventPreview);
  const q = useQuery({ queryKey: ["event-preview", eventId], queryFn: () => load({ data: { eventId } }), staleTime: 0, gcTime: 0, retry: false });
  if (q.isLoading) return <div className="grid min-h-screen place-items-center"><LoaderCircle className="size-6 animate-spin text-primary" /></div>;
  if (!q.data) return <div className="grid min-h-screen place-items-center px-4 text-center"><div className="space-y-3"><h1 className="font-display text-2xl font-semibold">Preview could not open</h1><p className="text-sm text-muted-foreground">This event was not found, or it belongs to another team.</p><Button asChild variant="outline"><Link to="/admin">Back</Link></Button></div></div>;
  return <EventPageView event={q.data.event} preview={{ eventId, published: q.data.published }} />;
}
