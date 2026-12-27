import { useEffect, useState } from "react";
import { BrandIcon } from "@/components/BrandMark";

let played = false;
const SEEN = `try{if(sessionStorage.getItem("cergema-intro"))document.documentElement.classList.add("intro-seen")}catch(e){}`;

/** The name appears for about a second, once per visit. Later page loads and in-app returns skip it. */
export function Intro() {
  const [show] = useState(() => !played);
  useEffect(() => { played = true; try { sessionStorage.setItem("cergema-intro", "1"); } catch { /* storage unavailable */ } }, []);
  if (!show) return null;
  return <><script dangerouslySetInnerHTML={{ __html: SEEN }}/>
    <div aria-hidden className="intro pointer-events-none fixed inset-0 z-[80] grid place-items-center bg-night text-night-foreground">
      <p data-on="true" className="flex items-center gap-3 font-display text-4xl font-semibold sm:text-5xl"><span className="blur-word"><BrandIcon className="size-13"/></span><span>{[..."utsara"].map((c, i) => <span key={i} className="blur-word" style={{ "--i": i + 1 } as React.CSSProperties}>{c}</span>)}</span></p>
    </div></>;
}
