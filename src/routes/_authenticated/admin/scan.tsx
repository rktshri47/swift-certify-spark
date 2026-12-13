import { createFileRoute } from "@tanstack/react-router";
import { lazyPanel } from "@/components/lazy-panel";

const ScanPanel = lazyPanel(() => import("@/components/ScanPanel").then((m) => m.ScanPanel));

export const Route = createFileRoute("/_authenticated/admin/scan")({
  head: () => ({ meta: [
    { title: "Gate scanner | CerGeMA" },
    { name: "description", content: "Scan attendee badges and check them in, online or offline." },
    { property: "og:title", content: "CerGeMA Gate Scanner" },
    { property: "og:description", content: "Scan attendee badges and check them in, online or offline." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (s: Record<string, unknown>): { eventId?: string | undefined } => ({ eventId: typeof s["eventId"] === "string" ? s["eventId"] : undefined }),
  component: Scanner,
});

function Scanner() { const s = Route.useSearch(); return <ScanPanel eventId={s.eventId} />; }
