import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Award, BarChart3, Building2, LayoutGrid, Wallet, CalendarCog, LogOut, QrCode, UserRound, Settings, ShieldCheck, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { OrgSwitcher } from "@/components/OrgSwitcher";
import { StaffAccessGate, useStaffAccess } from "@/components/StaffAccessGate";

export const Route = createFileRoute("/_authenticated/admin")({ component: AdminAccess });

function AdminAccess() {
  return <StaffAccessGate><AdminShell /></StaffAccessGate>;
}

const LAST_EVENT_KEY = "cergema-last-event";

function AdminShell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { roles } = useStaffAccess();
  const canConfigure = roles.includes("platform_admin");
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const inHub = pathname.startsWith("/admin/hub/");
  const volunteerOnly = roles.length > 0 && roles.every((r) => r === "volunteer");
  const [lastEvent, setLastEvent] = useState("");

  useEffect(() => {
    try { setLastEvent(window.localStorage.getItem(LAST_EVENT_KEY) ?? ""); } catch { /* storage unavailable */ }
  }, []);

  const nav = [
    { to: "/admin" as const, label: "Overview", icon: BarChart3, show: true },
    { to: "/admin/scan" as const, label: "Gate scan", icon: QrCode, show: volunteerOnly },
    { to: "/admin/roster" as const, label: "Roster", icon: UsersRound, show: volunteerOnly },
    { to: "/admin/events" as const, label: "Events", icon: CalendarCog, show: false },
    { to: "/admin/certificates" as const, label: "Designs", icon: Award, show: false },
    { to: "/admin/team" as const, label: "Team", icon: UsersRound, show: roles.some((r) => r === "platform_admin" || r === "org_admin") },
    { to: "/admin/wallet" as const, label: "Wallet", icon: Wallet, show: roles.some((r) => r === "platform_admin" || r === "org_admin") },
    { to: "/admin/organizations" as const, label: "Orgs", icon: Building2, show: canConfigure },
    { to: "/admin/staff" as const, label: "Staff", icon: ShieldCheck, show: canConfigure },
    { to: "/admin/settings" as const, label: "Settings", icon: Settings, show: canConfigure },
  ].filter((item) => item.show);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const showHub = !volunteerOnly;
  const cols = nav.length + (showHub ? 1 : 0);

  return <div className="min-h-screen bg-muted/40">
    {!inHub && <aside className="fixed inset-y-0 left-0 hidden w-64 border-r bg-card p-5 md:block">
      <BrandMark />
      <nav className="mt-9 space-y-1">
        {showHub && (lastEvent
          ? <Link to="/admin/hub/$eventId" params={{ eventId: lastEvent }} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground" activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}><LayoutGrid className="size-4" />Event Hub</Link>
          : <Link to="/admin/events" className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground" activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}><LayoutGrid className="size-4" />Event Hub</Link>)}
        {nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} activeOptions={{ exact: to === "/admin" }} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground" activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}><Icon className="size-4" />{label}</Link>)}
      </nav>
      <Button variant="ghost" className="absolute bottom-5 left-5" onClick={() => void signOut()}><LogOut />Sign out</Button>
    </aside>}
    <div className={inHub ? "" : "md:pl-64"}>
      <header className="flex h-16 items-center border-b bg-card px-4 md:px-8">
        <div className={inHub ? "" : "md:hidden"}><BrandMark compact /></div>
        {!inHub && !volunteerOnly && <div className="ml-3 min-w-0"><OrgSwitcher canCreate /></div>}
        <div className="ml-auto flex items-center gap-1">
          <p className="hidden text-xs text-muted-foreground sm:block">Secure staff workspace</p>
          <Button asChild variant="ghost" size="sm"><Link to="/dashboard"><UserRound />My account</Link></Button>
          <Button variant="ghost" size="sm" className={inHub ? "" : "md:hidden"} onClick={() => void signOut()}><LogOut />Sign out</Button>
        </div>
      </header>
      <Outlet />
    </div>
    {!inHub && <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {showHub && (lastEvent
        ? <Link to="/admin/hub/$eventId" params={{ eventId: lastEvent }} className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground" activeProps={{ className: "text-primary" }}><LayoutGrid className="size-5" />Event Hub</Link>
        : <Link to="/admin/events" className="flex h-16 flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground" activeProps={{ className: "text-primary" }}><LayoutGrid className="size-5" />Event Hub</Link>)}
      {nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className="flex h-16 flex-col items-center justify-center gap-1 text-[10px]"><Icon className="size-5" />{label}</Link>)}
    </nav>}
  </div>;
}
