import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Award, FileText, IndianRupee, LayoutDashboard, QrCode, Settings, UsersRound } from "lucide-react";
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
    { id: "overview" as const, label: "Overview", icon: LayoutDashboard },
    ...(showAccounts ? [{ id: "accounts" as const, label: "Accounts", icon: IndianRupee }] : []),
    { id: "participants" as const, label: "People", icon: UsersRound },
    { id: "gate" as const, label: "Gate", icon: QrCode },
  ].filter((t) => hubTabAllowed(batch, t.id));
  const tools = [
    { id: "certificates" as const, label: "Certificates", icon: Award },
    ...(showPapers ? [{ id: "papers" as const, label: "Papers", icon: FileText }] : []),
    { id: "settings" as const, label: "Settings", icon: Settings },
  ].filter((t) => hubTabAllowed(batch, t.id));
  return { q, papersQ, d, s, showPapers, showAccounts, tabs, tools, batch, home };
}

export function HubSideNav({ eventId, tab: asked }: { eventId: string; tab: HubTab }) {
  const { d, tabs, tools, batch, home } = useHubSections(eventId);
  const tab: HubTab = hubTabAllowed(batch, asked) ? asked : home;
  return <div>
    <Link to="/admin/my-events" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />All events</Link>
    <div className="mt-4 min-h-12">
      <p className="truncate text-xs font-semibold text-primary">{d?.event.organizationName ?? "\u00a0"}</p>
      <p className="mt-0.5 line-clamp-2 text-sm font-semibold">{d?.event.title ?? "Loading…"}</p>
    </div>
    <ul className="mt-4 flex flex-col gap-1">
      {[...tabs, ...tools].map((t, i) => <li key={t.id} className={i === tabs.length ? "mt-2 border-t pt-2" : ""}>
        <Link to="/admin/hub/$eventId" params={{ eventId }} search={{ tab: t.id }} aria-current={tab === t.id ? "page" : undefined} className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors ${tab === t.id ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
          <t.icon className="size-4 shrink-0" />{t.label}
        </Link></li>)}
    </ul>
  </div>;
}
