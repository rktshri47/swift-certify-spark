import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { CaretRight, SignOut } from "@phosphor-icons/react";
import { AccountAvatar } from "@/components/AccountAvatar";
import { BrandMark } from "@/components/BrandMark";
import { PageEnter } from "@/components/PageEnter";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSessionEmail } from "@/hooks/use-session";

export const navRow = "relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-frame-foreground/75 outline-none transition-colors before:absolute before:-left-3 before:top-1/2 before:h-0 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-ember before:transition-[height] before:duration-300 hover:bg-frame-foreground/8 hover:text-frame-foreground focus-visible:ring-2 focus-visible:ring-frame-foreground/60";
export const navRowOn = "bg-frame-foreground/10 font-medium text-frame-foreground before:h-5 [&_.live-icon]:text-ember";

export function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mt-6 first:mt-0"><p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-frame-foreground/55">{title}</p><div className="space-y-0.5">{children}</div></div>;
}

/** Name of the open page in the top bar, on the same line as the logo. */
export function FrameTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`truncate font-display text-lg font-semibold leading-7 md:relative md:top-[5px] md:text-xl md:leading-7 ${className}`}>{children}</span>;
}

/** The organization or event the menu belongs to. */
export function WorkspaceCard({ name, note }: { name: string; note?: string | undefined }) {
  return <div className="flex items-center gap-3 rounded-xl border border-frame-foreground/12 bg-frame-foreground/6 p-2.5 text-left">
    <span aria-hidden className="icon-tile grid size-9 shrink-0 place-items-center rounded-lg font-display text-base font-semibold [--t:var(--ember)] [--on:var(--ember-foreground)]">{name.trim().charAt(0).toUpperCase()}</span>
    <span className="min-w-0 flex-1"><span title={name} className="line-clamp-2 text-sm font-medium leading-snug text-frame-foreground">{name}</span>{note && <span className="block truncate text-xs text-frame-foreground/60">{note}</span>}</span>
  </div>;
}

/** A way to the other side of the account in the top bar: a small icon with its name under it on phones, where the side menu is hidden. */
export const switchTile = "flex shrink-0 flex-col items-center justify-center gap-0.5 whitespace-nowrap px-1 text-[10px] font-medium leading-3 outline-none focus-visible:ring-2";

const sheet = "min-h-[calc(100vh-4rem)] rounded-t-3xl bg-background text-foreground md:mr-3";

/** The signed-in workspace: navy frame, grouped side menu and one sheet for the page. */
export function AppFrame({ nav, left, right, onSignOut, children }: { nav: ReactNode; left?: ReactNode; right?: ReactNode; onSignOut: () => void; children: ReactNode }) {
  const email = useSessionEmail();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return <div className="frame-root min-h-screen bg-frame text-frame-foreground">
    <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col md:flex">
      <Link to="/" aria-label="Utsara home" className="flex h-16 shrink-0 items-center px-5"><BrandMark/></Link>
      <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4 no-scrollbar">{nav}</nav>
      <div className="space-y-2 p-3"><button type="button" className={navRow} onClick={onSignOut}><SignOut className="size-5"/>Sign out</button>
        <Link to="/dashboard" className="group flex items-center gap-3 rounded-xl border border-frame-foreground/12 p-2.5 outline-none transition-colors hover:bg-frame-foreground/8 focus-visible:ring-2 focus-visible:ring-frame-foreground/60"><AccountAvatar/><span className="min-w-0 flex-1"><span className="block text-sm font-medium">My account</span>{email && <span className="block truncate text-xs text-frame-foreground/60">{email}</span>}</span><CaretRight className="size-4 shrink-0 text-frame-foreground/50 transition-transform group-hover:translate-x-0.5"/></Link></div>
    </aside>
    <div className="md:pl-64">
      <header className="frame-top sticky top-0 z-40 flex h-16 items-center gap-3 bg-frame px-4 md:pl-6 md:pr-6 lg:pl-8 lg:pr-11"><Link to="/" aria-label="Utsara home" className="shrink-0 md:hidden"><BrandMark compact/></Link><div className="flex min-w-0 items-center gap-2">{left}</div>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 [&_button]:text-frame-foreground [&_button:hover]:bg-frame-foreground/12 [&_button:hover]:text-frame-foreground">{right}<ThemeToggle/><Link to="/dashboard" aria-label="My account" title="My account" className={`${switchTile} ${pathname === "/dashboard" ? "max-md:hidden" : ""} rounded-lg ring-frame-foreground/40 transition-shadow md:rounded-full md:px-0 md:hover:ring-2`}><AccountAvatar className="size-6 md:size-9"/><span className="md:hidden">My account</span></Link><button type="button" aria-label="Sign out" onClick={onSignOut} className="grid size-9 place-items-center rounded-full md:hidden"><SignOut className="size-5"/></button></div></header>
      <div className={sheet}><PageEnter on={pathname}>{children}</PageEnter></div>
    </div>
  </div>;
}

/** The empty frame, shown while access is being checked, so the page never flashes to a blank screen. */
export function FrameSkeleton({ label }: { label: string }) {
  const bar = "animate-pulse bg-frame-foreground/8 motion-reduce:animate-none"; const card = "animate-pulse rounded-2xl border bg-card motion-reduce:animate-none";
  return <div role="status" aria-label={label} className="frame-root min-h-screen bg-frame text-frame-foreground">
    <aside className="fixed inset-y-0 left-0 hidden w-64 md:block"><div className="flex h-16 items-center px-5"><BrandMark/></div><div className="space-y-3 px-3 pt-2"><div className={`h-14 rounded-xl ${bar}`}/>{[0, 1, 2, 3].map((i) => <div key={i} className={`h-8 rounded-lg ${bar}`}/>)}</div></aside>
    <div className="md:pl-64"><div className="flex h-16 items-center px-4 md:px-8"><span className="md:hidden"><BrandMark compact/></span></div>
      <div className={`${sheet} px-4 pt-8 sm:px-6 lg:px-8`}><div className="h-10 w-64 max-w-full animate-pulse rounded-xl bg-muted motion-reduce:animate-none"/><div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className={`h-36 ${card}`}/>)}</div><div className={`mt-6 h-80 ${card}`}/></div></div>
  </div>;
}
