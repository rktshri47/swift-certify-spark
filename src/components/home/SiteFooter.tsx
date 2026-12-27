import { Link } from "@tanstack/react-router";
import { BrandMark } from "@/components/BrandMark";

const LINK = "text-sm text-muted-foreground transition-colors hover:text-foreground";
const LEGAL = `${LINK} underline underline-offset-[3px]`;

/** Closing card with the page links; the name fades out beneath it. */
export function SiteFooter() {
  return <footer className="relative isolate overflow-hidden px-2 pt-10 sm:px-6 md:pt-14">
    <div className="relative z-10 mx-auto max-w-[76rem] rounded-[2rem] border border-foreground/8 bg-card px-6 py-9 text-card-foreground shadow-[0_24px_60px_-12px_rgb(20_25_45/0.14)] sm:px-10 md:rounded-[2.5rem] md:px-[3.75rem] md:pt-14 md:pb-12 dark:shadow-[0_24px_60px_-12px_rgb(0_0_0/0.6)]">
      <div className="flex flex-col justify-between gap-10 md:flex-row">
        <div>
          <Link to="/" aria-label="Utsara home" className="inline-flex"><BrandMark/></Link>
          <p className="mt-6 max-w-[25rem] text-sm leading-5 text-muted-foreground">Smart events. Instant certificates.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-[1fr_auto] gap-x-6 md:flex md:gap-x-20">
          <div><h2 className="text-base font-semibold leading-6">Product</h2><ul className="mt-4 space-y-2.5"><li><Link to="/events" className={LINK}>Events</Link></li><li><Link to="/download" className={LINK}>Certificates</Link></li><li><Link to="/pricing" className={LINK}>Pricing</Link></li></ul></div>
          <div><h2 className="text-base font-semibold leading-6">Company</h2><ul className="mt-4 space-y-2.5"><li><Link to="/about" className={LINK}>About</Link></li><li><a href="mailto:help@mangalhands.com" className={`${LINK} whitespace-nowrap`}>help@mangalhands.com</a></li></ul></div>
        </nav>
      </div>
      <div className="mt-10 flex flex-col-reverse gap-4 border-t border-foreground/8 pt-7 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">&copy; {new Date().getFullYear()} Utsara. All rights reserved.</p>
        <div className="flex gap-6"><Link to="/privacy" className={LEGAL}>Privacy Policy</Link><Link to="/terms" className={LEGAL}>Terms of Service</Link></div>
      </div>
    </div>
    <div aria-hidden className="mx-auto max-w-[76rem] select-none overflow-hidden [container-type:inline-size] h-20 md:h-48">
      <p className="-mt-[0.02em] -ml-[0.05em] whitespace-nowrap md:-mt-[0.06em] bg-linear-to-b from-foreground/14 from-15% to-foreground/0 to-55% bg-clip-text text-[35.5cqw] font-semibold leading-[0.9] tracking-[-0.045em] text-transparent">utsara</p>
    </div>
  </footer>;
}
