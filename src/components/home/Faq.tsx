import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus } from "@phosphor-icons/react";
import { BlurWords, Rise } from "@/components/motion";

type Item = { q: string; a: string };

/** Two columns of question cards; the open one lifts off the page. */
export function Faq({ items }: { items: readonly Item[] }) {
  const [open, setOpen] = useState<string | null>(items[0]?.q ?? null);
  const base = useId();
  const half = Math.ceil(items.length / 2);
  const card = (f: Item, i: number) => {
    const on = open === f.q; const id = `${base}-${i}`;
    return <Rise key={f.q} delay={(i % half) * 0.05}><div className={`rounded-2xl border transition-[background-color,box-shadow,border-color] duration-300 ${on ? "border-transparent bg-card shadow-[0_18px_40px_-18px_rgb(20_25_45/0.35),0_2px_4px_rgb(20_25_45/0.08)]" : "bg-transparent hover:bg-card/60"}`}>
      <h3><button type="button" aria-expanded={on} aria-controls={id} onClick={() => setOpen(on ? null : f.q)} className="flex w-full items-center justify-between gap-5 rounded-2xl px-5 py-5 text-left text-base font-medium leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6 sm:text-lg">
        {f.q}<span className="key-button grid size-10 shrink-0 place-items-center rounded-xl bg-card">{on ? <Minus className="size-4"/> : <Plus className="size-4"/>}</span>
      </button></h3>
      <AnimatePresence initial={false}>{on && <motion.div id={id} initial={{ height: 0, opacity: 0, filter: "blur(6px)" }} animate={{ height: "auto", opacity: 1, filter: "blur(0px)" }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }} className="overflow-hidden">
        <p className="px-5 pb-6 pr-20 text-sm leading-6 text-muted-foreground sm:px-6 sm:pr-24">{f.a}</p></motion.div>}</AnimatePresence>
    </div></Rise>;
  };
  return <section aria-label="Frequently asked questions" className="mx-auto max-w-6xl">
    <div className="text-center"><p className="key-button inline-block rounded-full bg-card px-4 py-1.5 text-sm font-medium">Frequently asked questions</p>
      <h2 className="mt-6 text-4xl font-semibold leading-tight md:text-5xl"><BlurWords text="Everything you need to" accent="know"/></h2></div>
    <div className="mt-12 grid items-start gap-4 lg:grid-cols-2 lg:gap-6"><div className="space-y-4">{items.slice(0, half).map(card)}</div><div className="space-y-4">{items.slice(half).map((f, i) => card(f, i + half))}</div></div>
  </section>;
}
