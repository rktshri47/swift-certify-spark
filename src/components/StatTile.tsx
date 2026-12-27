import type { ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";

const TINT = { violet: "bg-tile-violet/12 text-tile-violet", rose: "bg-tile-rose/12 text-tile-rose", blue: "bg-primary/12 text-primary", orange: "bg-tile-orange/14 text-tile-orange", teal: "bg-tile-teal/14 text-tile-teal" } as const;

/** One headline number with a tinted icon. */
export function StatTile({ icon: I, tint, value, label, sub }: { icon: Icon; tint: keyof typeof TINT; value: ReactNode; label: string; sub?: string | undefined }) {
  return <div className="h-full min-w-0 rounded-2xl border bg-card p-4 transition-shadow hover:shadow-md sm:p-5"><span className={`grid size-12 place-items-center rounded-xl ${TINT[tint]}`}><I weight="duotone" className="size-6"/></span>
    <p className="mt-4 truncate font-display text-2xl font-semibold">{value}</p><p className="truncate text-sm text-muted-foreground">{label}</p>{sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}</div>;
}
