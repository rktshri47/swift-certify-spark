import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { PublicHeader } from "@/components/PublicHeader";
import { SiteFooter } from "@/components/home/SiteFooter";

export function LegalPage({ title, intro, effective = "27 December 2026", children }: { title: string; intro: string; effective?: string; children: ReactNode }) {
  return <div className="min-h-screen bg-background">
    <PublicHeader />
    <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 md:py-20">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Utsara · Legal</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
      <p className="mt-4 text-sm text-muted-foreground">Effective date: {effective}</p>
      <p className="mt-6 leading-7 text-muted-foreground">{intro}</p>
      <div className="mt-10 space-y-9 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_p]:leading-7 [&_p]:text-muted-foreground [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_li]:leading-7 [&_li]:text-muted-foreground [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4">
        {children}
        <section><h2>Contact us</h2><p>For questions about this policy or your Utsara account, email <a href="mailto:help@mangalhands.com">help@mangalhands.com</a>.</p><p>MANGAL HANDS (OPC) PRIVATE LIMITED<br />T2/603, Bhagirathi Enclave, Saheed Path, Awadh Vihar Yojna, Lucknow, Uttar Pradesh – 226002, India.</p></section>
      </div>
      <nav aria-label="Legal pages" className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t pt-6 text-sm text-primary">
        <Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link>
        <Link to="/terms" className="underline underline-offset-4">Terms of Service</Link>
      </nav>
    </main>
    <div className="px-2 pb-2"><SiteFooter /></div>
  </div>;
}