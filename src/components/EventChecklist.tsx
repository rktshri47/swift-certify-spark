import { CaretRight } from "@phosphor-icons/react";
import type { ChecklistStep } from "@/lib/event-checklist";

/** "What next": only the steps still open, each going straight to its screen. */
export function EventChecklist({ steps, onOpen }: { steps: { id: ChecklistStep; label: string }[]; onOpen: (id: ChecklistStep) => void }) {
  if (!steps.length) return null;
  return <section aria-labelledby="what-next" className="rounded-2xl border bg-card p-4 md:p-6">
    <h2 id="what-next" className="text-base font-semibold">What next</h2>
    <ul className="mt-2 divide-y">{steps.map((s) => <li key={s.id}>
      <button type="button" onClick={() => onOpen(s.id)} className="flex w-full items-center gap-3 py-3 text-left text-sm hover:text-primary"><span aria-hidden className="size-4 shrink-0 rounded-full border-2 border-primary/50" /><span className="mr-auto">{s.label}</span><CaretRight className="size-4 shrink-0 text-muted-foreground" /></button></li>)}</ul>
  </section>;
}
