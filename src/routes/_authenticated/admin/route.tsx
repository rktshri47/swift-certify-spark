import { useEffect } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PLATFORM_SCOPE, setActiveOrgId, useActiveOrgId } from "@/hooks/use-active-org";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { getTeam } from "@/lib/team.functions";
import { ArrowLeft, ArrowSquareOut, Buildings, CalendarDots, Certificate, ChartLineUp, CurrencyInr, Eye, EyeSlash, GearSix, Gauge, Scan, ShieldCheck, UserCircle, UsersFour, UsersThree, Wallet } from "@phosphor-icons/react";
import { supabase } from "@/integrations/supabase/client";
import { AppFrame, FrameTitle, NavGroup, WorkspaceCard, navRow, navRowOn } from "@/components/AppFrame";
import { LiveIcon } from "@/components/LiveIcon";
import { WalletPill } from "@/components/WalletPill";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { StaffAccessGate, useStaffAccess } from "@/components/StaffAccessGate";
import { HubSideNav, HUB_TABS, useHubSections, type HubTab } from "@/components/HubSideNav";

export const Route = createFileRoute("/_authenticated/admin")({ component: AdminAccess });

function AdminAccess() {
  const queryClient = useQueryClient(); const [activeOrg] = useActiveOrgId();
  // Fetched alongside the access check rather than after it. The server checks access again before answering.
  useEffect(() => { if (activeOrg && activeOrg !== PLATFORM_SCOPE) void queryClient.prefetchQuery({ queryKey: ["org-overview", activeOrg], queryFn: () => getOrgOverview({ data: { organizationId: activeOrg } }) }); }, [queryClient, activeOrg]);
  return <StaffAccessGate><AdminShell /></StaffAccessGate>;
}

function AdminShell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { roles } = useStaffAccess();
  const canConfigure = roles.includes("platform_admin");
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const rawTab = useRouterState({ select: (s) => (s.location.search as { tab?: string }).tab });
  const inHub = pathname.startsWith("/admin/hub/");
  const hubEventId = inHub ? pathname.split("/")[3] : undefined;
  const hubTab: HubTab = HUB_TABS.includes(rawTab as HubTab) ? (rawTab as HubTab) : "overview";
  const volunteerOnly = roles.length > 0 && roles.every((r) => r === "volunteer");
  const [activeOrg] = useActiveOrgId();
  const inPlatform = !activeOrg || activeOrg === PLATFORM_SCOPE;
  const orgQ = useQuery({ queryKey: ["org-overview", activeOrg], queryFn: () => getOrgOverview({ data: { organizationId: activeOrg } }), enabled: !(canConfigure && inPlatform) });
  const showAll = canConfigure && inPlatform;
  // The team list is ready before Team is opened.
  const teamOrg = !volunteerOnly && !inPlatform && orgQ.data?.org ? activeOrg : null;
  useEffect(() => { if (teamOrg) void queryClient.prefetchQuery({ queryKey: ["team", teamOrg], queryFn: () => getTeam({ data: { orgId: teamOrg } }) }); }, [queryClient, teamOrg]);
  const plan = orgQ.data?.org?.tier;
  const orgName = showAll ? undefined : orgQ.data?.org?.name;
  const events = showAll || volunteerOnly ? [] : (orgQ.data?.org?.recent ?? []).slice(0, 4);

  const nav = [
    { to: "/admin" as const, label: "Overview", icon: Gauge, show: true },
    { to: "/admin/my-events" as const, label: "Events", icon: CalendarDots, show: !volunteerOnly },
    { to: "/admin/scan" as const, label: "Gate scan", icon: Scan, show: volunteerOnly },
    { to: "/admin/roster" as const, label: "Roster", icon: UsersThree, show: volunteerOnly },
    { to: "/admin/certificates" as const, label: "Designs", icon: Certificate, show: false },
    { to: "/admin/team" as const, label: "Team", icon: UsersThree, show: !volunteerOnly },
    { to: "/admin/wallet" as const, label: "Wallet", icon: Wallet, show: roles.some((r) => r === "platform_admin" || r === "org_admin" || r === "event_manager") },
    { to: "/admin/revenue" as const, label: "Revenue", icon: ChartLineUp, show: canConfigure },
    { to: "/admin/organizations" as const, label: "Orgs", icon: Buildings, show: canConfigure },
    { to: "/admin/staff" as const, label: "Staff", icon: UsersFour, show: canConfigure },
    { to: "/admin/settings" as const, label: "Settings", icon: GearSix, show: canConfigure },
  ].filter((item) => item.show);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    window.localStorage.removeItem("cergema-active-org");
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const cols = nav.length;
  // Volunteers only do gate work, so they land straight on the scanner.
  useEffect(() => { if (volunteerOnly && pathname === "/admin") void navigate({ to: "/admin/scan", replace: true }); }, [volunteerOnly, pathname, navigate]);

  const here = [...nav].reverse().find((n) => pathname.startsWith(n.to))?.label ?? "Overview";
  const title = pathname.startsWith("/admin/events") ? "Events" : pathname.startsWith("/admin/certificates") ? "Designs" : pathname.startsWith("/admin/invoice") ? "Wallet" : here;
  const main = nav.filter((n) => n.to !== "/admin/my-events" && n.to !== "/admin/settings");
  const row = ({ to, label, icon: Icon }: (typeof nav)[number]) => <Link key={to} to={to} activeOptions={{ exact: to === "/admin" }} className={navRow} activeProps={{ className: navRowOn }}><LiveIcon icon={Icon}/>{label}</Link>;
  const pill = "inline-flex h-9 items-center gap-2 rounded-full border border-frame-foreground/25 bg-frame-foreground/10 px-4 text-sm max-sm:px-3 max-sm:[&_svg]:hidden";
  const accountNav = <NavGroup title="Account">
    <Link to="/dashboard" hash="profile" hashScrollIntoView={false} className={navRow}><LiveIcon icon={UserCircle}/>My profile</Link>
    {canConfigure && row({ to: "/admin/settings", label: "Settings", icon: GearSix, show: true })}
  </NavGroup>;

  return <AppFrame onSignOut={() => void signOut()}
    nav={hubEventId && !volunteerOnly ? <>
      <Link to="/admin/my-events" className={navRow}><ArrowLeft className="size-5 shrink-0"/>All events</Link>
      <HubSideNav eventId={hubEventId} tab={hubTab}/>
      {accountNav}
    </> : <>
      <div className="mb-5"><WorkspaceCard name={showAll ? "Platform" : orgName ?? "Organizational workspace"} note={showAll ? "SuperAdmin console" : plan ? `${TIER_LABEL[plan] ?? plan} plan` : undefined}/></div>
      <NavGroup title="Overview">{main.map(row)}</NavGroup>
      {!volunteerOnly && <NavGroup title="Events">
        <Link to="/admin/my-events" className={navRow} activeProps={{ className: navRowOn }}><LiveIcon icon={CalendarDots}/>All events</Link>
        {events.map((e) => <Link key={e.id} to="/admin/hub/$eventId" params={{ eventId: e.id }} className={navRow}><span aria-hidden className={`mx-1.5 size-2 shrink-0 rounded-full ${e.status === "live" ? "bg-ember" : "bg-frame-foreground/40"}`}/><span className="truncate">{e.title}</span></Link>)}
      </NavGroup>}
      {accountNav}
    </>}
    left={hubEventId ? <EventStatus eventId={hubEventId} pill={pill}/> : <FrameTitle>{title}</FrameTitle>}
    right={<>
      {canConfigure && !inPlatform && <button type="button" className="hidden h-9 items-center gap-2 rounded-full px-3 text-sm sm:flex" onClick={() => { setActiveOrgId(PLATFORM_SCOPE); void navigate({ to: "/admin" }); }}><ShieldCheck weight="duotone" className="size-4"/>SuperAdmin console</button>}
      {!volunteerOnly && <WalletPill roles={roles} className="border-frame-foreground/20 bg-frame-foreground/8 hover:bg-frame-foreground/15"/>}</>}>
    <Outlet />
    {!inHub && <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} activeOptions={{ exact: to === "/admin" }} className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground" activeProps={{ className: "text-primary font-semibold" }}><LiveIcon icon={Icon} className="size-6"/>{label}</Link>)}
    </nav>}
  </AppFrame>;
}

function EventStatus({ eventId, pill }: { eventId: string; pill: string }) {
  const { d } = useHubSections(eventId);
  if (!d || d.event.certificateOnly) return null;
  const live = d.event.published && !d.event.completed;
  return <><span className={pill}>{live ? <Eye weight="duotone" className="size-4"/> : <EyeSlash weight="duotone" className="size-4"/>}{d.event.completed ? "Completed" : live ? "Live" : "Draft"}</span>
    {d.event.published && <a href={`/events/${d.event.slug}`} target="_blank" rel="noopener noreferrer" className="hidden h-9 items-center gap-2 rounded-full px-3 text-sm hover:bg-frame-foreground/12 sm:inline-flex"><ArrowSquareOut className="size-4"/>View event page</a>}</>;
}
