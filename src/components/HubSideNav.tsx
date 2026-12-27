import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Certificate, CurrencyInr, FileText, Gauge, GearSix, Scan, UsersThree } from "@phosphor-icons/react";
import { navRow, navRowOn } from "@/components/AppFrame";
import { getEventReport } from "@/lib/staff-data.functions";
import { getEventPapers } from "@/lib/abstract.functions";
import { summarize } from "@/lib/event-report";
import { hubHomeTab, hubTabAllowed } from "@/lib/event-kind";

export type HubTab = "overview" | "accounts" | "participants" | "gate" | "certificates" | "papers" | "settings";
export const HUB_TABS: HubTab[] = ["overview", "accounts", "participants", "gate", "certificates", "papers", "settings"];

/** Shared by the admin shell sidebar and the hub page so both show the same sections. */
export function useHubSections(eventId: string) {
  const q = useQuery({ queryKey: ["event-report", eventId], queryFn: () => getEventReport({ data: { eventId } }), refetchInterval: 30000 });
  const papersQ = useQuery({ queryKey: ["event-papers", eventId], queryFn: () => getEventPapers({ data: { eventId } }) });
  const d = q.data; const s = d ? summarize(d.rows) : null;
  const batch = Boolean(d?.event.certificateOnly); const home = hubHomeTab(batch);
  const showPapers = !batch && Boolean(papersQ.data?.settings.enabled || papersQ.data?.abstracts.length);
  const showAccounts = !batch && Boolean(d && s && (d.event.isPaid || s.collected > 0 || s.pendingCount > 0));
  const tabs = [
    { id: "overview" as const, label: "Overview", icon: Gauge },
    ...(showAccounts ? [{ id: "accounts" as const, label: "Accounts", icon: CurrencyInr }] : []),
    { id: "participants" as const, label: "People", icon: UsersThree },
    { id: "gate" as const, label: "Gate", icon: Scan },
  ].filter((t) => hubTabAllowed(batch, t.id));
  const tools = [
    { id: "certificates" as const, label: "Certificates", icon: Certificate },
    ...(showPapers ? [{ id: "papers" as const, label: "Papers", icon: FileText }] : []),
    { id: "settings" as const, label: "Settings", icon: GearSix },
  ].filter((t) => hubTabAllowed(batch, t.id));
  return { q, papersQ, d, s, showPapers, showAccounts, tabs, tools, batch, home };
}

/** Sections of the open event, nested under its name in the side menu. */
export function HubSideNav({ eventId, tab: asked }: { eventId: string; tab: HubTab }) {
  const { d, tabs, tools, batch, home } = useHubSections(eventId);
  const tab: HubTab = hubTabAllowed(batch, asked) ? asked : home;
  return <div className="rounded-xl bg-frame-foreground/7 p-1.5">
    <p className="line-clamp-2 px-2.5 py-1.5 text-sm font-medium text-frame-foreground">{d?.event.title ?? "Loading…"}</p>
    <ul className="space-y-0.5">{[...tabs, ...tools].map((t) => <li key={t.id}>
      <Link to="/admin/hub/$eventId" params={{ eventId }} search={{ tab: t.id }} aria-current={tab === t.id ? "page" : undefined} className={`${navRow} pl-5 ${tab === t.id ? navRowOn : ""}`}><t.icon weight="duotone" className="size-5 shrink-0"/>{t.label}</Link></li>)}</ul>
  </div>;
}
