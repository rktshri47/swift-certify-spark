import { createFileRoute } from "@tanstack/react-router";
import { RosterPanel } from "@/components/RosterPanel";
export const Route=createFileRoute("/_authenticated/admin/roster")({
  head:()=>({meta:[{title:"Event roster | CerGeMA"},{name:"description",content:"Search the live participant roster for an assigned event."},{property:"og:title",content:"CerGeMA Event Roster"},{property:"og:description",content:"Live participant roster for assigned events."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
  validateSearch: (s: Record<string, unknown>): { eventId?: string | undefined } => ({ eventId: typeof s["eventId"] === "string" ? s["eventId"] : undefined }),
  component:Roster,
});

function Roster(){const s=Route.useSearch();return <RosterPanel eventId={s.eventId}/>}
