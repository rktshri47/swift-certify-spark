import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";

/** Closing panel: the page links and the name, very large. */
export function SiteFooter() {
  const link = "transition-colors hover:text-ember";
  return <footer className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night text-night-foreground">
    <div className="relative z-10 flex flex-wrap items-start justify-between gap-8 px-5 pt-10 sm:px-10 md:pt-14">
      <p className="max-w-xs font-display text-xl font-medium leading-snug">Smart events. Instant certificates.</p>
      <nav aria-label="Footer" className="grid grid-cols-2 gap-x-14 gap-y-3 text-sm text-night-foreground/75"><Link to="/events" className={link}>Events</Link><Link to="/pricing" className={link}>Pricing</Link><Link to="/download" className={link}>Certificates</Link><Link to="/about" className={link}>About</Link></nav>
    </div>
    <div aria-hidden className="relative z-10 mt-14 overflow-hidden [container-type:inline-size] md:mt-20">
      <motion.p initial={{ y: "70%" }} whileInView={{ y: "6%" }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: 1.1, ease: [0.2, 0.7, 0.2, 1] }} className="select-none whitespace-nowrap bg-linear-to-b from-ember from-25% to-ember/5 bg-clip-text text-center font-[Sora,sans-serif] text-[29cqw] font-bold leading-[1.1] tracking-[-0.025em] text-transparent">utsara</motion.p>
    </div>
  </footer>;
}
