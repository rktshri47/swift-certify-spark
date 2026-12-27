import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";

/** Closing panel: the page links and the name. */
export function SiteFooter() {
  const link = "transition-colors hover:text-ember";
  return <footer className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night text-night-foreground">
    <div className="relative z-10 flex flex-wrap items-start justify-between gap-6 px-5 pt-7 sm:px-10 md:pt-9">
      <p className="max-w-xs font-display text-xl font-medium leading-snug">Smart events. Instant certificates.</p>
      <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm text-night-foreground/75 sm:gap-x-14"><Link to="/events" className={link}>Events</Link><Link to="/pricing" className={link}>Pricing</Link><Link to="/download" className={link}>Certificates</Link><Link to="/about" className={link}>About</Link><Link to="/privacy" className={link}>Privacy Policy</Link><Link to="/terms" className={link}>Terms of Service</Link><a href="mailto:help@mangalhands.com" className={`${link} col-span-2`}>help@mangalhands.com</a></nav>
    </div>
    <div aria-hidden className="relative z-10 mt-4 overflow-hidden px-5 [container-type:inline-size] sm:px-10 md:-mt-6">
      <motion.p initial={{ y: "70%" }} whileInView={{ y: "6%" }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: 1.1, ease: [0.2, 0.7, 0.2, 1] }} className="select-none whitespace-nowrap bg-linear-to-b from-ember from-25% to-ember/5 bg-clip-text font-[Sora,sans-serif] text-[25cqw] md:text-[17cqw] font-bold leading-[1.1] -ml-[0.04em] tracking-[-0.025em] text-transparent">utsara</motion.p>
    </div>
  </footer>;
}
