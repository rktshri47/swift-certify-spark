import { ChevronDown } from "@/components/icons";

/** One collapsible settings card: title on the left, a short status on the right. Used on every settings-style screen so they look alike. */
export function Fold({ title, badge, defaultOpen = false, children }: { title: string; badge?: string | undefined; defaultOpen?: boolean; children: React.ReactNode }) {
  return <details className="group rounded-2xl border bg-card" open={defaultOpen || undefined}>
    <summary className="flex cursor-pointer list-none items-center gap-2 p-5 font-semibold [&::-webkit-details-marker]:hidden"><ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" /><span className="mr-auto">{title}</span>{badge && <span className="max-w-[50%] truncate rounded-full bg-muted px-2.5 py-0.5 text-xs font-normal text-muted-foreground">{badge}</span>}</summary>
    <div className="px-5 pb-5">{children}</div>
  </details>;
}
