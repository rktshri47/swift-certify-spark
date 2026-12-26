import { createFileRoute } from "@tanstack/react-router";
import { EventEditor } from "@/components/EventEditor";
import { SignatoryVault } from "@/components/SignatoryVault";
import { PaperSettingsSection } from "@/components/PapersPanel";

export const Route = createFileRoute("/_authenticated/admin/events")({
  head: () => ({ meta: [{ title: "Manage events — Utsara" }, { name: "description", content: "Create and edit Utsara event pages." }, { property: "og:title", content: "Manage events — Utsara" }, { property: "og:description", content: "Create and edit Utsara event pages." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (s: Record<string, unknown>): { eventId?: string | undefined } => ({ eventId: typeof s["eventId"] === "string" ? s["eventId"] : undefined }),
  component: EventsAdmin,
});

function EventsAdmin() {
  const { eventId } = Route.useSearch();
  return <EventEditor key={eventId ?? "new"} eventId={eventId} afterPartners={eventId && eventId !== "new" ? <SignatoryVault key={eventId} eventId={eventId} /> : null} extraSection={(id) => <PaperSettingsSection key={id} eventId={id} />} />;
}
