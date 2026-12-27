import { Link } from "@tanstack/react-router";
import { CalendarDots, House, Info, SquaresFour, Tag, UserCircle } from "@phosphor-icons/react";
import { useSessionEmail } from "@/hooks/use-session";
import { LiveIcon } from "@/components/LiveIcon";
import { InstallApp } from "@/components/InstallApp";

export function MobileBar() {
  const email = useSessionEmail();
  const items = [
    { to: "/events" as const, label: "Events", icon: CalendarDots },
    { to: "/about" as const, label: "About", icon: Info },
    { to: "/" as const, label: "Home", icon: House },
    { to: "/pricing" as const, label: "Pricing", icon: Tag },
    email ? { to: "/dashboard" as const, label: "My account", icon: SquaresFour } : { to: "/auth" as const, label: "Sign in", icon: UserCircle },
  ];
  return <><InstallApp /><nav className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">{items.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground" activeProps={{ className: "text-primary" }} activeOptions={{ exact: to === "/" }}><LiveIcon icon={Icon} className="size-6"/><span>{label}</span></Link>)}</nav></>;
}
