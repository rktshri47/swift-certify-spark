import { useEffect } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PLATFORM_SCOPE, setActiveOrgId, useActiveOrgId } from "@/hooks/use-active-org";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { Award, BarChart3, IndianRupee, Building2, LayoutGrid, Wallet, LogOut, QrCode, UserRound, Settings, ShieldCheck, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { StaffAccessGate, useStaffAccess } from "@/components/StaffAccessGate";
import { HubSideNav, HUB_TABS, type HubTab } from "@/components/HubSideNav";

export const Route = createFileRoute("/_authenticated/admin")({ component: AdminAccess });

function AdminAccess() {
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
  const [activeOrg] = useActiveOrgId();
  const inPlatform = !activeOrg || activeOrg === PLATFORM_SCOPE;
  const orgQ = useQuery({ queryKey: ["org-overview", activeOrg], queryFn: () => getOrgOverview({ data: { organizationId: activeOrg } }), enabled: !inPlatform });
  const orgName = inPlatform ? undefined : orgQ.data?.org?.name;
  const volunteerOnly = roles.length > 0 && roles.every((r) => r === "volunteer");

  const nav = [
    { to: "/admin" as const, label: "Overview", icon: BarChart3, show: true },
    { to: "/admin/my-events" as const, label: "Events", icon: LayoutGrid, show: !volunteerOnly },
    { to: "/admin/scan" as const, label: "Gate scan", icon: QrCode, show: volunteerOnly },
    { to: "/admin/roster" as const, label: "Roster", icon: UsersRound, show: volunteerOnly },
    { to: "/admin/certificates" as const, label: "Designs", icon: Award, show: false },
    { to: "/admin/team" as const, label: "Team", icon: UsersRound, show: !volunteerOnly },
    { to: "/admin/wallet" as const, label: "Wallet", icon: Wallet, show: roles.some((r) => r === "platform_admin" || r === "org_admin" || r === "event_manager") },
    { to: "/admin/revenue" as const, label: "Revenue", icon: IndianRupee, show: canConfigure },
    { to: "/admin/organizations" as const, label: "Orgs", icon: Building2, show: canConfigure },
    { to: "/admin/staff" as const, label: "Staff", icon: ShieldCheck, show: canConfigure },
    { to: "/admin/settings" as const, label: "Settings", icon: Settings, show: canConfigure },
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

  return <div className="min-h-screen bg-muted/40">
    <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto border-r bg-card p-5 pb-20 md:block">
      <BrandMark />
      <nav className="mt-9 space-y-1">
        {inHub && hubEventId ? <HubSideNav eventId={hubEventId} tab={hubTab} /> : nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} activeOptions={{ exact: to === "/admin" }} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground" activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}><Icon className="size-4" />{label}</Link>)}
      </nav>
      <Button variant="ghost" className="absolute bottom-5 left-5" onClick={() => void signOut()}><LogOut />Sign out</Button>
    </aside>
    <div className="md:pl-64">
      <header className="flex h-16 items-center border-b bg-card px-4 md:px-8">
        <div className="md:hidden"><BrandMark compact /></div>
        <div className="ml-auto flex items-center gap-1">
          {canConfigure && !inPlatform
            ? <><p className="hidden max-w-56 truncate text-xs font-medium sm:block"><Building2 className="mr-1 inline size-3.5" />{orgName ?? "Organization"}</p>
                <Button variant="outline" size="sm" onClick={() => { setActiveOrgId(PLATFORM_SCOPE); void navigate({ to: "/admin" }); }}><ShieldCheck />SuperAdmin console</Button></>
            : <p className="hidden text-xs font-medium text-muted-foreground sm:block">{canConfigure ? <><ShieldCheck className="mr-1 inline size-3.5 text-primary" />Platform SuperAdmin console</> : orgName ?? "Organizational workspace"}</p>}
          <Button asChild variant="ghost" size="sm"><Link to="/dashboard"><UserRound />My account</Link></Button>
          <Button variant="ghost" size="sm" className="md:hidden" onClick={() => void signOut()}><LogOut />Sign out</Button>
        </div>
      </header>
      <Outlet />
    </div>
    {!inHub && <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} activeOptions={{ exact: to === "/admin" }} className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground" activeProps={{ className: "text-primary font-semibold" }}><Icon className="size-5" />{label}</Link>)}
    </nav>}
  </div>;
}
