import { Link } from "@tanstack/react-router";
import { CalendarDays, House, LayoutDashboard, Search, Tag, UserRound } from "lucide-react";
import { useSessionEmail } from "@/hooks/use-session";
import { InstallApp } from "@/components/InstallApp";

export function MobileBar() {
  const email = useSessionEmail();
  const items = [
    { to: "/events" as const, label: "Events", icon: CalendarDays },
    { to: "/download" as const, label: "Find", icon: Search },
    { to: "/" as const, label: "Home", icon: House },
    { to: "/pricing" as const, label: "Pricing", icon: Tag },
    email ? { to: "/dashboard" as const, label: "My account", icon: LayoutDashboard } : { to: "/auth" as const, label: "Sign in", icon: UserRound },
  ];
  return <><InstallApp /><nav className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">{items.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground" activeProps={{ className: "text-primary" }} activeOptions={{ exact: to === "/" }}><Icon className="size-5" /><span>{label}</span></Link>)}</nav></>;
}
