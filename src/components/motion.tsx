import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Turns true once the element has scrolled into view. */
export function useSeen<T extends Element>(amount = 0.3) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    document.documentElement.classList.add("motion-ready");
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: amount });
    io.observe(el);
    return () => io.disconnect();
  }, [amount]);
  return [ref, seen] as const;
}

/** Text whose words sharpen out of a blur one by one. `accent` words follow in the italic face. `now` starts at first paint, without waiting for scripts. */
export function BlurWords({ text, accent, accentClass = "", now = false, delay = 0 }: { text: string; accent?: string; accentClass?: string; now?: boolean; delay?: number }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const words = text.split(" ");
  const word = (w: string, i: number) => <span key={i} className="blur-word" style={{ "--i": i } as CSSProperties}>{w}</span>;
  const spaced = (list: string[], from: number) => list.flatMap((w, i) => [i ? " " : "", word(w, from + i)]);
  return <span ref={ref} data-on={now || seen} style={{ "--d": `${delay}s` } as CSSProperties}>
    {spaced(words, 0)}{accent && <>{" "}<span className={`font-accent ${accentClass}`}>{spaced(accent.split(" "), words.length)}</span></>}
  </span>;
}

/** Lifts and sharpens a block when it scrolls into view. */
export function Rise({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.12);
  return <div ref={ref} data-on={seen} className={`rise ${className}`} style={{ "--d": `${delay}s` } as CSSProperties}>{children}</div>;
}

/** Soft, weighted scrolling with a mouse wheel. Phones keep their native scroll. */
export function SmoothScroll() {
  useEffect(() => {
    if (reduced() || !window.matchMedia("(pointer: fine)").matches) return;
    let stop = () => {}; let gone = false;
    void import("lenis").then(({ default: Lenis }) => {
      if (gone) return;
      const lenis = new Lenis({ autoRaf: true, lerp: 0.12, anchors: true });
      stop = () => lenis.destroy();
    });
    return () => { gone = true; stop(); };
  }, []);
  return null;
}

/* Numbers that count up (or down to ₹0) once they scroll into view. */
export function CountTo({ from, to, prefix = "", suffix = "" }: { from: number; to: number; prefix?: string; suffix?: string }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const [n, setN] = useState(to); // the page itself carries the real figure
  useEffect(() => {
    if (!seen) return;
    if (reduced()) { setN(to); return; }
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => { const k = Math.min(1, (now - t0) / 1400); setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [seen, from, to]);
  return <span ref={ref}>{prefix}{n.toLocaleString("en-IN")}{suffix}</span>;
}

/* A rolling ribbon of everything we offer. Pauses when you point at it. */
export function OfferingsRibbon({ items }: { items: readonly string[] }) {
  const row = <ul className="flex shrink-0 items-center">{items.map((t) => <li key={t} className="whitespace-nowrap border-l border-night-foreground/20 px-10 font-display text-lg font-medium text-night-foreground/80">{t}</li>)}</ul>;
  return <div className="group relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]" aria-label="What CerGeMA offers">
    <div className="flex w-max animate-[ribbon-roll_38s_linear_infinite] group-hover:[animation-play-state:paused]">{row}<div aria-hidden className="flex">{row}</div></div>
  </div>;
}
