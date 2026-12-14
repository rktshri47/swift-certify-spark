import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronsDown } from "lucide-react";

/* A tiny spring engine: every moving thing below is a damped spring chasing a target, so it overshoots,
   wobbles and settles like a real object. No animation library needed. */
type S = { p: number; v: number };
const spring = (p = 0): S => ({ p, v: 0 });
function tick(s: S, target: number, dt: number, k = 170, c = 11) { s.v += (-k * (s.p - target) - c * s.v) * dt; s.p += s.v * dt; }
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useFrame(cb: (dt: number, t: number) => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (reduced()) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { ref.current(Math.min(0.032, (now - last) / 1000), now / 1000); last = now; raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/* ───────── How it works: three cards that float, tilt toward the cursor, can be flicked around,
   and a ball that drops from step to step to show the order things happen. ───────── */
type Step = { icon: LucideIcon; title: string; text: string };
type Body = { x: S; y: S; rx: S; ry: S; hover: { nx: number; ny: number } | null; drag: { sx: number; sy: number } | null; dx: number; dy: number };

export function HowItWorks({ steps }: { steps: readonly Step[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const badges = useRef<(HTMLSpanElement | null)[]>([]);
  const ball = useRef<HTMLDivElement>(null);
  const bodies = useRef<Body[]>(steps.map(() => ({ x: spring(), y: spring(), rx: spring(), ry: spring(), hover: null, drag: null, dx: 0, dy: 0 })));
  const b = useRef({ x: spring(), y: spring(-70), squash: spring(1), seen: false });
  const prev = useRef(-1);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setActive((a) => (a + 1) % steps.length), 2600);
    return () => clearInterval(id);
  }, [paused, steps.length]);

  useFrame((dt, t) => {
    const w = wrap.current?.getBoundingClientRect();
    if (!w) return;
    bodies.current.forEach((body, i) => {
      const el = cards.current[i];
      if (!el) return;
      const bob = Math.sin(t * 1.4 + i * 1.7) * 5; // idle hover, each card out of phase
      const lift = i === active ? -12 : 0;
      const tx = body.drag ? body.dx : 0, ty = (body.drag ? body.dy : 0) + bob + lift;
      tick(body.x, tx, dt, body.drag ? 420 : 120, body.drag ? 30 : 9);
      tick(body.y, ty, dt, body.drag ? 420 : 120, body.drag ? 30 : 9);
      tick(body.ry, body.hover ? body.hover.nx * 14 : 0, dt, 200, 14);
      tick(body.rx, body.hover ? -body.hover.ny * 12 : 0, dt, 200, 14);
      const swing = clamp(body.x.v * -0.012, -14, 14); // the card swings when you throw it
      el.style.transform = `translate3d(${body.x.p}px,${body.y.p}px,0) perspective(900px) rotateX(${body.rx.p}deg) rotateY(${body.ry.p}deg) rotateZ(${body.x.p * 0.02 + swing}deg)`;
      el.style.boxShadow = `0 ${14 + (i === active ? 12 : 0) - body.y.p * 0.4}px ${30 + (i === active ? 14 : 0)}px -14px hsl(0 0% 0% / ${i === active ? 0.28 : 0.16})`;
    });
    const el = ball.current, target = badges.current[active];
    if (!el || !target) return;
    const r = target.getBoundingClientRect();
    const cx = r.left - w.left + r.width / 2, cy = r.top - w.top + r.height / 2;
    const s = b.current;
    if (!s.seen) { s.x.p = cx; s.seen = true; }
    if (prev.current !== active) { prev.current = active; s.y.p = -70; s.y.v = 0; s.squash.v = -6; }
    tick(s.x, cx, dt, 55, 7); // swings across with a lag
    tick(s.y, 0, dt, 260, 7.5); // falls and bounces onto the badge
    tick(s.squash, 1, dt, 300, 12);
    el.style.transform = `translate3d(${s.x.p - 9}px,${cy - 9 + s.y.p - 34}px,0) scale(${1 + (1 - s.squash.p) * 0.4},${s.squash.p})`;
    el.style.opacity = "1";
  });

  const move = (i: number, e: RPointerEvent<HTMLDivElement>) => {
    const body = bodies.current[i]!, r = e.currentTarget.getBoundingClientRect();
    body.hover = { nx: clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), ny: clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1) };
    if (body.drag) { body.dx = e.clientX - body.drag.sx; body.dy = e.clientY - body.drag.sy; }
  };
  const release = (i: number) => { const body = bodies.current[i]!; body.drag = null; body.dx = 0; body.dy = 0; };

  return <div ref={wrap} className="relative mt-10 [perspective:1200px]" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
    <div aria-hidden className="pointer-events-none absolute left-8 right-8 top-[44px] hidden border-t-2 border-dashed border-primary/30 md:block"/>
    <div ref={ball} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 hidden size-[18px] rounded-full bg-accent opacity-0 shadow-[0_6px_14px_-2px_hsl(0_0%_0%/0.35)] md:block"/>
    <div className="grid gap-6 md:grid-cols-3 md:gap-10">{steps.map(({ icon: Icon, title, text }, i) =>
      <div key={title} ref={(el) => { cards.current[i] = el; }} style={{ touchAction: "pan-y", willChange: "transform" }}
        className="relative z-10 cursor-grab select-none rounded-md border bg-card p-6 active:cursor-grabbing"
        onPointerEnter={() => setActive(i)}
        onPointerMove={(e) => move(i, e)}
        onPointerLeave={() => { bodies.current[i]!.hover = null; release(i); }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); bodies.current[i]!.drag = { sx: e.clientX, sy: e.clientY }; setActive(i); }}
        onPointerUp={() => release(i)} onPointerCancel={() => release(i)}>
        <div className="flex items-center gap-3">
          <span ref={(el) => { badges.current[i] = el; }} className={`grid size-10 place-items-center rounded-full bg-primary font-semibold text-primary-foreground transition-shadow duration-500 ${i === active ? "shadow-[0_0_0_6px_color-mix(in_oklab,var(--primary)_22%,transparent)]" : ""}`}>{i + 1}</span>
          <Icon className="size-5 text-primary"/>
        </div>
        <h3 className="mt-4 text-lg font-semibold">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p>
      </div>)}</div>
    <p className="mt-6 text-center text-xs text-muted-foreground">Hover to tilt · drag and let go — they bounce back</p>
  </div>;
}

/* ───────── Numbers that count up (or down to ₹0) when they scroll into view. ───────── */
export function CountTo({ from, to, prefix = "", suffix = "" }: { from: number; to: number; prefix?: string; suffix?: string }) {
  const [ref, seen] = useInView<HTMLSpanElement>();
  const [n, setN] = useState(reduced() ? to : from);
  useEffect(() => {
    if (!seen || reduced()) { if (seen) setN(to); return; }
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => { const k = clamp((now - t0) / 1400, 0, 1); setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [seen, from, to]);
  return <span ref={ref}>{prefix}{n}{suffix}</span>;
}

/* ───────── A rolling ribbon of everything we offer. Pauses when you point at it. ───────── */
export function OfferingsRibbon({ items }: { items: readonly string[] }) {
  const row = <ul className="flex shrink-0 items-center gap-3 pr-3">{items.map((t) => <li key={t} className="whitespace-nowrap rounded-full border border-accent/40 bg-accent/10 px-4 py-2 text-sm font-medium text-background">{t}</li>)}</ul>;
  return <div className="group relative mt-10 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]" aria-label="What CerGeMA offers">
    <div className="flex w-max animate-[ribbon-roll_38s_linear_infinite] group-hover:[animation-play-state:paused]">{row}<div aria-hidden className="flex">{row}</div></div>
  </div>;
}

/* ───────── A hanging placard. Pull the tab down (or tap it) and the sign swings open;
   every time it opens the offers drop in one by one. ───────── */
export function PullPlacard({ items }: { items: readonly { icon: LucideIcon; title: string; text: string }[] }) {
  const [open, setOpen] = useState(false);
  const [opens, setOpens] = useState(0);
  const group = useRef<HTMLDivElement>(null);
  const st = useRef({ pull: spring(), ang: spring(), drag: null as null | { sx: number; sy: number }, dx: 0, dy: 0, moved: false });

  const toggle = (next: boolean) => {
    const s = st.current;
    s.ang.v += next ? 26 : -18; s.pull.v += next ? 420 : -260; // a kick, so it swings
    setOpen(next);
    if (next) setOpens((n) => n + 1);
  };

  useFrame((dt, t) => {
    const s = st.current, el = group.current;
    if (!el) return;
    const sway = open ? 0 : Math.sin(t * 1.1) * 1.4;
    tick(s.pull, s.drag ? clamp(s.dy, -20, 110) * 0.55 : 0, dt, s.drag ? 400 : 140, s.drag ? 28 : 8);
    tick(s.ang, s.drag ? clamp(s.dx * 0.07, -14, 14) : sway, dt, 60, 2.6); // lightly damped: a pendulum
    el.style.setProperty("--pull", `${Math.max(-10, s.pull.p).toFixed(2)}px`);
    el.style.transform = `rotate(${s.ang.p.toFixed(2)}deg)`;
  });

  const down = (e: RPointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); const s = st.current; s.drag = { sx: e.clientX, sy: e.clientY }; s.dx = 0; s.dy = 0; s.moved = false; };
  const move = (e: RPointerEvent<HTMLButtonElement>) => { const s = st.current; if (!s.drag) return; s.dx = e.clientX - s.drag.sx; s.dy = e.clientY - s.drag.sy; if (Math.abs(s.dy) > 6 || Math.abs(s.dx) > 6) s.moved = true; };
  const up = () => { const s = st.current; if (!s.drag) return; const dy = s.dy; s.drag = null; if (s.moved) { if (dy > 40 && !open) toggle(true); else if (dy < -30 && open) toggle(false); } };

  return <div className="relative mt-10 flex flex-col items-center">
    <div aria-hidden className="h-2 w-full max-w-3xl rounded-full bg-background/25"/>
    <div ref={group} style={{ transformOrigin: "50% 0", willChange: "transform" }} className="flex w-full max-w-3xl flex-col items-center">
      <div aria-hidden className="flex w-3/5 justify-between"><span className="w-px bg-background/50 [height:calc(1.75rem+var(--pull,0px))]"/><span className="w-px bg-background/50 [height:calc(1.75rem+var(--pull,0px))]"/></div>
      <div className="w-full overflow-hidden rounded-md border-2 border-accent bg-foreground shadow-[0_18px_40px_-12px_hsl(0_0%_0%/0.55)]">
        <div className="bg-accent px-5 py-3 text-center text-accent-foreground">
          <p className="font-display text-lg font-semibold md:text-xl">Everything we offer</p>
          <p className="text-xs opacity-80">{open ? "Pull up to roll it back" : "Pull the tab down to open"}</p>
        </div>
        <div className={`grid transition-[grid-template-rows] duration-700 ease-[cubic-bezier(.34,1.3,.64,1)] ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="overflow-hidden"><ul className="grid gap-3 p-4 sm:grid-cols-2">{items.map(({ icon: Icon, title, text }, i) =>
            <li key={`${opens}-${title}`} style={open ? { animation: `placard-drop .6s cubic-bezier(.34,1.56,.64,1) ${i * 90}ms both` } : undefined} className="flex gap-3 rounded-md border border-background/15 bg-background/5 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground"><Icon className="size-4"/></span>
              <span><span className="block text-sm font-semibold">{title}</span><span className="block text-xs leading-5 text-background/70">{text}</span></span>
            </li>)}</ul></div>
        </div>
        <button type="button" aria-expanded={open} aria-label={open ? "Roll the placard up" : "Open the placard of offers"}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onClick={() => { if (st.current.moved) { st.current.moved = false; return; } toggle(!open); }}
          style={{ touchAction: "none" }} className="flex w-full cursor-grab items-center justify-center gap-2 border-t border-accent/40 bg-accent/15 py-2 text-xs font-semibold uppercase tracking-wide text-accent active:cursor-grabbing">
          <ChevronsDown className={`size-4 transition-transform duration-500 ${open ? "rotate-180" : "animate-bounce"}`}/>{open ? "Roll up" : "Pull down"}
        </button>
      </div>
    </div>
  </div>;
}
