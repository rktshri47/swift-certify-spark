import { Link } from "@tanstack/react-router";
import { Search, UserRound } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "@/components/ui/button";

export function PublicHeader() {
  return <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-xl"><div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 md:px-8"><Link to="/" aria-label="CerGeMA home"><BrandMark /></Link><nav className="hidden items-center gap-7 text-sm font-medium md:flex"><Link to="/" activeProps={{ className: "text-primary" }}>Events</Link><Link to="/download" activeProps={{ className: "text-primary" }}>Certificates</Link></nav><div className="flex items-center gap-1"><Button asChild variant="ghost" size="icon"><Link to="/download" aria-label="Find certificate"><Search /></Link></Button><ThemeToggle /><Button asChild variant="outline" className="hidden sm:inline-flex"><Link to="/auth"><UserRound /> Staff access</Link></Button></div></div></header>;
}