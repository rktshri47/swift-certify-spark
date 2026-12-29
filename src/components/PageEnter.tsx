import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Eases its content in whenever `on` changes. Nothing is remounted, so anything typed or opened inside stays. */
export function PageEnter({ on, lift = false, className, children }: { on: string; lift?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const run = el.animate(lift ? [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 340, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    return () => run.cancel();
  }, [on, lift]);
  return <div ref={ref} className={className}>{children}</div>;
}

const block = "animate-pulse rounded-2xl border bg-card motion-reduce:animate-none";

/** Holds the space of a list while it loads, so nothing jumps when it arrives. */
export function ListSkeleton({ rows = 2 }: { rows?: number }) {
  return <div role="status" aria-label="Loading" className="mt-3 space-y-3">{Array.from({ length: rows }, (_, i) => <div key={i} className={`h-36 ${block}`}/>)}</div>;
}

/** Holds the space of a two-column tool while it loads. */
export function PanelSkeleton() {
  return <div role="status" aria-label="Loading"><div className="flex items-center justify-between py-3"><div className="h-10 w-40 animate-pulse rounded-full bg-muted motion-reduce:animate-none"/><div className="h-10 w-28 animate-pulse rounded-full bg-muted motion-reduce:animate-none"/></div>
    <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]"><div className={`h-[34rem] ${block}`}/><div className={`h-[34rem] ${block}`}/></div></div>;
}

/** Holds the space of a card with short rows (people, organizations, payments) while it loads. */
export function RowsSkeleton({ rows = 4, className = "mt-6" }: { rows?: number; className?: string }) {
  const bar = "rounded-full bg-muted";
  return <div role="status" aria-label="Loading" className={`${className} animate-pulse divide-y rounded-2xl border bg-card motion-reduce:animate-none`}>{Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-4 p-4"><div className="size-10 shrink-0 rounded-full bg-muted"/><div className="min-w-0 flex-1 space-y-2.5"><div className={`h-3.5 w-2/5 ${bar}`}/><div className={`h-3 w-3/5 ${bar}`}/></div><div className={`hidden h-8 w-20 sm:block ${bar}`}/></div>)}</div>;
}
