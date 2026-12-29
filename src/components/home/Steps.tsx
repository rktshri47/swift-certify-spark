import { useEffect, useRef, useState } from "react";
import { BlurWords } from "@/components/motion";
import certificateArt from "@/assets/steps/certificate.webp";
import createArt from "@/assets/steps/create.webp";
import gateArt from "@/assets/steps/gate.webp";

const STEPS = [
  { art: createArt, title: "Create your event", text: "Add the details, your logo and partners. Share one link for registration." },
  { art: gateArt, title: "Welcome people at the gate", text: "Scan each entry pass with any phone — works even with weak internet." },
  { art: certificateArt, title: "Certificates, instantly", text: "Every attendee gets a print-ready certificate anyone can verify online." },
];
const ART = STEPS.map((s) => s.art);

/** How far along the pictures are for a scroll position from 0 to 1: each rests a while, then changes into the next. */
const REST = 0.16, CHANGE = (1 - REST * STEPS.length) / (STEPS.length - 1);
function moment(p: number) {
  const i = Math.min(STEPS.length - 1, Math.floor(p / (REST + CHANGE)));
  return Math.min(STEPS.length - 1, i + Math.max(0, (p - i * (REST + CHANGE) - REST) / CHANGE));
}

/** The picture stays in place while the page scrolls past; its squares rearrange into the next step. */
export function Steps() {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState(0);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = track.current, cv = canvas.current;
    if (!el || !cv) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let morph: { draw: (at: number) => void; fit: (width: number) => void } | null = null, asked = false, gone = false, raf = 0;
    const paint = () => {
      raf = 0;
      const box = el.getBoundingClientRect(), room = box.height - window.innerHeight;
      const at = moment(Math.min(1, Math.max(0, -box.top / Math.max(1, room))));
      setStep(Math.round(at));
      morph?.draw(at);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const load = async () => {
      if (asked || calm.matches) return;
      asked = true;
      try {
        const { createPixelMorph } = await import("./pixel-morph");
        const made = await createPixelMorph(cv, ART, window.innerWidth < 768 ? 2 : 1);
        if (gone || calm.matches) return;
        made.fit(cv.clientWidth); morph = made; paint(); setLive(true);
      } catch { /* The plain pictures stay and fade from one to the next. */ }
    };
    const near = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { near.disconnect(); void load(); } }, { rootMargin: "800px 0px" });
    const size = new ResizeObserver(() => { morph?.fit(cv.clientWidth); queue(); });
    const calmed = () => { if (calm.matches) { morph = null; asked = false; setLive(false); } else void load(); queue(); };
    near.observe(el); size.observe(cv); calm.addEventListener("change", calmed);
    window.addEventListener("scroll", queue, { passive: true });
    queue();
    return () => { gone = true; cancelAnimationFrame(raf); near.disconnect(); size.disconnect(); calm.removeEventListener("change", calmed); window.removeEventListener("scroll", queue); };
  }, []);

  return <section ref={track} className="relative h-[320svh] bg-background">
    <div className="sticky top-16 mx-auto grid h-[calc(100svh-4rem)] max-w-7xl content-center gap-x-16 gap-y-5 px-3 pb-16 sm:px-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:grid-rows-[auto_auto] md:gap-y-10 md:pb-6">
      <h2 className="text-center text-3xl font-semibold leading-[1.08] sm:text-4xl md:self-end md:text-left lg:text-5xl"><BlurWords text="Three simple steps, from first form to final" accent="certificate." accentClass="text-primary"/></h2>
      <div aria-hidden className="relative mx-auto aspect-[4/3] w-full max-w-[min(100%,calc((100svh-24rem)*1.333))] md:col-start-2 md:row-span-2 md:row-start-1 md:max-w-[min(100%,calc((100svh-9rem)*1.333))] md:self-center">
        {STEPS.map(({ art, title }, i) => <img key={title} src={art} alt="" width={1000} height={750} decoding="async" className={`absolute inset-0 size-full transition-opacity duration-500 ${live ? "invisible" : ""} ${step === i ? "opacity-100" : "opacity-0"}`}/>)}
        <canvas ref={canvas} className={`absolute inset-0 size-full ${live ? "" : "invisible"}`}/>
      </div>
      <ol className="grid text-center md:gap-2 md:self-start md:text-left">{STEPS.map(({ title, text }, i) => <li key={title} aria-current={step === i ? "step" : undefined} className={`px-4 transition-[opacity,border-color] duration-300 max-md:[grid-area:1/1] md:border-l-2 md:py-3 md:pl-6 ${step === i ? "md:border-ember" : "max-md:opacity-0"}`}>
        <h3 className={`text-xl font-semibold transition-colors duration-300 ${step === i ? "" : "md:text-muted-foreground"}`}>{title}</h3>
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground md:mx-0">{text}</p>
      </li>)}</ol>
    </div>
  </section>;
}
