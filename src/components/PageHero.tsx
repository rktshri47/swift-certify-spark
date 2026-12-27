import type { ReactNode } from "react";
import { BlurWords, SmoothScroll } from "@/components/motion";

/** Opening navy panel shared by the public pages. `overlap` leaves room for a card that rises over its lower edge. */
export function PageHero({ eyebrow, title, accent, center = false, overlap = false, children }: { eyebrow?: string; title: string; accent?: string; center?: boolean; overlap?: boolean; children?: ReactNode }) {
  return <div className="px-2"><SmoothScroll/><section className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night text-night-foreground">
    <div className={`relative z-10 mx-auto max-w-7xl px-5 pt-14 sm:px-8 md:pt-20 ${overlap ? "pb-32 md:pb-40" : "pb-14 md:pb-20"} ${center ? "text-center" : ""}`}>
      {eyebrow && <p className="blur-block text-xs font-bold uppercase tracking-[0.12em] text-ember">{eyebrow}</p>}
      <h1 className={`mt-3 text-balance text-4xl font-semibold leading-[1.05] sm:text-5xl md:text-6xl ${center ? "mx-auto max-w-4xl" : "max-w-4xl"}`}><BlurWords now text={title} {...(accent ? { accent, accentClass: "text-ember" } : {})}/></h1>
      {children && <div className={`blur-block mt-5 text-base leading-7 text-night-foreground/75 [animation-delay:.3s] ${center ? "mx-auto max-w-2xl" : "max-w-3xl"}`}>{children}</div>}
    </div>
  </section></div>;
}

/** Floating card that rises over a PageHero with `overlap`. */
export const HERO_CARD = "blur-block relative z-10 -mt-24 rounded-3xl border bg-card shadow-[0_30px_60px_-30px_rgb(20_25_45/0.45)] md:-mt-28 [animation-delay:.4s]";

/** Full navy stage for sign-in style pages. */
export const STAGE = "ember-glow relative isolate grid min-h-screen place-items-center overflow-hidden bg-night px-4 py-10";
export const STAGE_CARD = "blur-block relative z-10 w-full max-w-md rounded-3xl border bg-card p-7 text-card-foreground shadow-2xl sm:p-9";
