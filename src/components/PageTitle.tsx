import type { ReactNode } from "react";

/** The one heading style of the signed-in pages: the home page's face, with its italic accent on the last word. */
export const PAGE_TITLE = "text-balance font-display text-3xl font-semibold leading-[1.1] text-foreground md:text-4xl";

export function PageTitle({ eyebrow, children, after, className = "" }: { eyebrow?: ReactNode; children: string; after?: ReactNode; className?: string }) {
  const cut = children.lastIndexOf(" ");
  return <>
    {eyebrow && <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-primary">{eyebrow}</p>}
    <h1 className={`${PAGE_TITLE} ${eyebrow ? "mt-2" : ""} ${className}`}>{cut < 0 ? children : <>{children.slice(0, cut)} <span className="font-accent text-[1.08em] text-primary">{children.slice(cut + 1)}</span></>}{after}</h1>
  </>;
}
