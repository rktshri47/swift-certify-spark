import type { ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";
import { LiveIcon } from "@/components/LiveIcon";

const TINT = { violet: "[--t:var(--tile-violet)]", rose: "[--t:var(--tile-rose)]", blue: "[--t:var(--primary)]", orange: "[--t:var(--tile-orange)]", teal: "[--t:var(--tile-teal)]" } as const;

/** One headline number with a tinted icon. */
export function StatTile({ icon: I, tint, value, label, sub }: { icon: Icon; tint: keyof typeof TINT; value: ReactNode; label: string; sub?: string | undefined }) {
  return <div className="live h-full min-w-0 rounded-2xl border bg-card p-4 transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0 sm:p-5"><span className={`icon-tile grid size-12 place-items-center rounded-[0.9rem] ${TINT[tint]}`}><LiveIcon icon={I} className="size-6"/></span>
    <p className="mt-4 truncate font-display text-2xl font-semibold sm:text-3xl">{value}</p><p className="truncate text-sm text-muted-foreground">{label}</p>{sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}</div>;
}
