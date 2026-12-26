import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** true while the element is on screen (turns false again when it scrolls away, so the entrance replays). */
function useOnScreen<T extends Element>(repeat: boolean) {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined" || reduced()) { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e) return;
      if (e.isIntersecting) { setOn(true); if (!repeat) io.disconnect(); } else if (repeat) setOn(false);
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [repeat]);
  return [ref, on] as const;
}

/* Numbers that count up (or down to ₹0) once they scroll into view. */
export function CountTo({ from, to, prefix = "", suffix = "" }: { from: number; to: number; prefix?: string; suffix?: string }) {
  const [ref, seen] = useOnScreen<HTMLSpanElement>(false);
  const [n, setN] = useState(from);
  useEffect(() => {
    if (!seen) return;
    if (reduced()) { setN(to); return; }
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => { const k = Math.min(1, (now - t0) / 1400); setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [seen, from, to]);
  return <span ref={ref}>{prefix}{n}{suffix}</span>;
}

/* A rolling ribbon of everything we offer. Pauses when you point at it. */
export function OfferingsRibbon({ items }: { items: readonly string[] }) {
  const row = <ul className="flex shrink-0 items-center gap-3 pr-3">{items.map((t) => <li key={t} className="whitespace-nowrap px-4 py-2 text-sm font-medium text-night-foreground/85 before:mr-7 before:text-ember before:content-['✦']">{t}</li>)}</ul>;
  return <div className="group relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]" aria-label="What CerGeMA offers">
    <div className="flex w-max animate-[ribbon-roll_38s_linear_infinite] group-hover:[animation-play-state:paused]">{row}<div aria-hidden className="flex">{row}</div></div>
  </div>;
}

export type PlacardItem = { icon: LucideIcon; title: string; text: string };

/* Placards that hang from strings, fall in from above one after another, swing and settle.
   They fall in again whenever you scroll back to them. Hover lifts a placard. */
export function FallingPlacards({ items, numbered = false, dark = false, className = "" }: { items: readonly PlacardItem[]; numbered?: boolean; dark?: boolean; className?: string }) {
  const [ref, on] = useOnScreen<HTMLDivElement>(true);
  return <div ref={ref} className={`pt-8 ${className}`}>
    <div aria-hidden className={`mb-0 h-1.5 w-full rounded-full ${dark ? "bg-background/25" : "bg-border"}`}/>
    <ul className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">{items.map(({ icon: Icon, title, text }, i) =>
      <li key={title} style={{ transformOrigin: "50% 0", animation: on ? `placard-fall .95s cubic-bezier(.2,.7,.3,1) ${i * 160}ms both` : undefined, opacity: on ? undefined : 0 }} className="relative">
        <span aria-hidden className={`absolute -top-0 left-[22%] h-7 w-px -translate-y-full ${dark ? "bg-background/50" : "bg-muted-foreground/40"}`}/>
        <span aria-hidden className={`absolute -top-0 right-[22%] h-7 w-px -translate-y-full ${dark ? "bg-background/50" : "bg-muted-foreground/40"}`}/>
        <div className={`h-full rounded-md border p-6 shadow-sm transition duration-300 hover:-translate-y-2 hover:rotate-[0.6deg] hover:shadow-xl ${dark ? "border-background/15 bg-background/5" : "bg-card"}`}>
          <div className="flex items-center gap-3">
            {numbered && <span className="grid size-10 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">{i + 1}</span>}
            <span className={`grid size-10 place-items-center rounded-md ${dark ? "bg-accent text-accent-foreground" : "bg-primary/10 text-primary"}`}><Icon className="size-5"/></span>
          </div>
          <h3 className="mt-4 text-lg font-semibold">{title}</h3>
          <p className={`mt-1 text-sm leading-6 ${dark ? "text-background/70" : "text-muted-foreground"}`}>{text}</p>
        </div>
      </li>)}</ul>
  </div>;
}
