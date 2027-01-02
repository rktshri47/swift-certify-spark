import { Link, useRouterState } from "@tanstack/react-router";
import { MagnifyingGlass, SignOut, SquaresFour, UserCircle } from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { MyWalletPill } from "@/components/WalletPill";
import { Button } from "@/components/ui/button";
import { useSessionEmail, useSignOut } from "@/hooks/use-session";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const NAV = [{ to: "/", label: "Home" }, { to: "/events", label: "Events" }, { to: "/download", label: "Certificates" }, { to: "/pricing", label: "Pricing" }, { to: "/about", label: "About" }] as const;

function focusField(id: string) {
  const field = document.getElementById(id);
  if (!(field instanceof HTMLElement)) return;
  field.focus({ preventScroll: true });
  field.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** Opens the search already on this page; elsewhere offers the two public searches. */
function HeaderSearch() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/events" || pathname === "/events/") return <Button type="button" variant="ghost" size="icon" className="rounded-full" aria-label="Search events" title="Search events" onClick={() => focusField("event-search")}><MagnifyingGlass /></Button>;
  if (pathname === "/download") return <Button type="button" variant="ghost" size="icon" className="rounded-full" aria-label="Find a certificate" title="Find a certificate" onClick={() => focusField("certificate-search")}><MagnifyingGlass /></Button>;
  return <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="rounded-full" aria-label="Search" title="Search"><MagnifyingGlass /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48">
      <DropdownMenuItem asChild><Link to="/events" hash="event-search">Find event</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link to="/download" hash="certificate-search">Find certificate</Link></DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function PublicHeader() {
  const email = useSessionEmail();
  const signOut = useSignOut();
  return <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl"><div className="grid h-16 grid-cols-[1fr_auto] items-center px-4 md:grid-cols-[1fr_auto_1fr] md:px-5">
    <Link to="/" aria-label="Utsara home" className="justify-self-start"><BrandMark /></Link>
    <nav className="hidden items-center gap-1 rounded-full border bg-card/70 p-1 text-sm font-medium md:flex">{NAV.map(({ to, label }) => <Link key={to} to={to} activeOptions={{ exact: to === "/" }} className="rounded-full px-4 py-1.5 transition-colors hover:bg-foreground/5" activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary" }}>{label}</Link>)}</nav>
    <div className="flex items-center gap-1 justify-self-end"><HeaderSearch /><ThemeToggle />{email ? <><MyWalletPill className="bg-card/70 hover:bg-foreground/5 max-sm:hidden"/><Button asChild variant="outline" className="hidden rounded-full sm:inline-flex"><Link to="/dashboard"><SquaresFour weight="duotone" /> My account</Link></Button><Button variant="ghost" size="icon" className="rounded-full" aria-label="Sign out" onClick={() => void signOut()}><SignOut /></Button></> : <Button asChild variant="outline" className="hidden rounded-full sm:inline-flex"><Link to="/auth"><UserCircle weight="duotone" /> Sign in</Link></Button>}</div>
  </div></header>;
}
