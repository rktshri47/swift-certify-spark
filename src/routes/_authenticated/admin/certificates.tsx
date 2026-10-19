import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CertificateDesigner } from "@/components/CertificateDesigner";

export const Route = createFileRoute("/_authenticated/admin/certificates")({
  validateSearch: (s) => z.object({ eventId: z.string().uuid().optional() }).parse({ eventId: typeof s["eventId"] === "string" ? s["eventId"] : undefined }),
  head: () => ({ meta: [
    { title: "Certificate designs — CerGeMA staff" },
    { name: "description", content: "Design each event's certificate in three simple steps: background, content and logos, then placement." },
    { property: "og:title", content: "Certificate designs — CerGeMA staff" },
    { property: "og:description", content: "Design certificate layouts for CerGeMA events." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DesignerRoute,
});

function DesignerRoute() {
  const search = Route.useSearch();
  return <CertificateDesigner eventId={search.eventId} />;
}

