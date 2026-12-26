import { useEffect, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { SignOut } from "@phosphor-icons/react";
import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";

export const navRow = "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-frame-foreground/80 outline-none transition-colors hover:bg-frame-foreground/10 hover:text-frame-foreground focus-visible:ring-2 focus-visible:ring-frame-foreground/60";
export const navRowOn = "bg-frame-foreground/18 font-medium text-frame-foreground";

export function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mt-6 first:mt-0"><p className="px-3 pb-1.5 text-xs text-frame-foreground/65">{title}</p><div className="space-y-0.5">{children}</div></div>;
}

/** The signed-in workspace: blue frame, grouped side menu and one white sheet for the page. */
export function AppFrame({ nav, left, right, onSignOut, children }: { nav: ReactNode; left?: ReactNode; right?: ReactNode; onSignOut: () => void; children: ReactNode }) {
  useEffect(() => { const c = document.documentElement.classList; c.add("app-skin"); return () => c.remove("app-skin"); }, []);
  return <div className="min-h-screen bg-frame text-frame-foreground">
    <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col md:flex">
      <Link to="/" aria-label="CerGeMA home" className="px-5 py-3.5"><BrandMark chip/></Link>
      <nav aria-label="Workspace" className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">{nav}</nav>
      <div className="p-3"><button type="button" className={navRow} onClick={onSignOut}><SignOut className="size-5"/>Sign out</button></div>
    </aside>
    <div className="md:pl-64">
      <header className="flex h-16 items-center gap-3 px-4 md:pl-0 md:pr-5"><Link to="/" aria-label="CerGeMA home" className="md:hidden"><BrandMark compact chip/></Link><div className="flex min-w-0 items-center gap-2">{left}</div>
        <div className="ml-auto flex shrink-0 items-center gap-1 [&_button]:text-frame-foreground [&_button:hover]:bg-frame-foreground/12 [&_button:hover]:text-frame-foreground">{right}<ThemeToggle/><button type="button" aria-label="Sign out" onClick={onSignOut} className="grid size-9 place-items-center rounded-full md:hidden"><SignOut className="size-5"/></button></div></header>
      <div className="min-h-[calc(100vh-4rem)] rounded-t-3xl bg-background text-foreground md:mr-3">{children}</div>
    </div>
  </div>;
}
