import { Link } from "@tanstack/react-router";
import { MagnifyingGlass, SignOut, SquaresFour, UserCircle } from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { MyWalletPill } from "@/components/WalletPill";
import { Button } from "@/components/ui/button";
import { useSessionEmail, useSignOut } from "@/hooks/use-session";

const NAV = [{ to: "/events", label: "Events" }, { to: "/download", label: "Certificates" }, { to: "/pricing", label: "Pricing" }, { to: "/about", label: "About" }] as const;

export function PublicHeader() {
  const email = useSessionEmail();
  const signOut = useSignOut();
  return <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl"><div className="grid h-16 grid-cols-[1fr_auto] items-center px-4 md:grid-cols-[1fr_auto_1fr] md:px-5">
    <Link to="/" aria-label="Utsara home" className="justify-self-start"><BrandMark /></Link>
    <nav className="hidden items-center gap-1 rounded-full border bg-card/70 p-1 text-sm font-medium md:flex">{NAV.map(({ to, label }) => <Link key={to} to={to} className="rounded-full px-4 py-1.5 transition-colors hover:bg-foreground/5" activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary" }}>{label}</Link>)}</nav>
    <div className="flex items-center gap-1 justify-self-end"><Button asChild variant="ghost" size="icon" className="rounded-full"><Link to="/download" aria-label="Find certificate"><MagnifyingGlass /></Link></Button><ThemeToggle />{email ? <><MyWalletPill className="bg-card/70 hover:bg-foreground/5 max-sm:hidden"/><Button asChild variant="outline" className="hidden rounded-full sm:inline-flex"><Link to="/dashboard"><SquaresFour weight="duotone" /> My account</Link></Button><Button variant="ghost" size="icon" className="rounded-full" aria-label="Sign out" onClick={() => void signOut()}><SignOut /></Button></> : <Button asChild variant="outline" className="hidden rounded-full sm:inline-flex"><Link to="/auth"><UserCircle weight="duotone" /> Sign in</Link></Button>}</div>
  </div></header>;
}
