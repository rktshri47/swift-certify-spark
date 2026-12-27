import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BadgeCheck, LoaderCircle } from "@/components/icons";
import { PublicHeader } from "@/components/PublicHeader";
import { HERO_CARD, PageHero } from "@/components/PageHero";
import { SiteFooter } from "@/components/home/SiteFooter";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitEnterpriseEnquiry, submitGuestEnterpriseEnquiry, getEnterprisePrefill } from "@/lib/enterprise.functions";

export const Route = createFileRoute("/enterprise")({
  head: () => ({ meta: [{ title: "Enterprise enquiry | CerGeMA" }, { name: "description", content: "Tell us about your institution and we will prepare an Enterprise plan for you." }, { property: "og:title", content: "CerGeMA Enterprise enquiry" }, { property: "og:description", content: "Enterprise plans for universities and large networks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: EnterprisePage,
});

function EnterprisePage() {
  const submitAuth = useServerFn(submitEnterpriseEnquiry);
  const submitGuest = useServerFn(submitGuestEnterpriseEnquiry);
  const prefill = useServerFn(getEnterprisePrefill);
  const [signedIn, setSignedIn] = useState(false);
  const [pre, setPre] = useState<{ name?: string; email?: string; mobile?: string; institution?: string; city?: string }>({});
  const [ver, setVer] = useState(0);
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session || !alive) return;
      setSignedIn(true);
      try { const p = await prefill(); if (alive) { setPre(p); setVer((v) => v + 1); } } catch { /* keep blank */ }
    });
    return () => { alive = false; };
  }, [prefill]);
  const submit = signedIn ? submitAuth : submitGuest;
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [done, setDone] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const num = (k: string) => { const v = String(f.get(k) ?? "").trim(); return v ? Number(v) : undefined; };
    setBusy(true); setMsg("");
    try {
      await submit({ data: { institutionName: String(f.get("institution")), contactName: String(f.get("name")), email: String(f.get("email")), mobile: String(f.get("mobile")).replace(/[\s()-]/g, ""),
        city: String(f.get("city") ?? ""), branches: num("branches"), yearlyCertificates: num("yearly"), message: String(f.get("message") ?? "") } });
      setDone(true);
    } catch (err) { setMsg(err instanceof Error && err.message.startsWith("Too many") ? err.message : "Please check the details. Mobile should have 10 to 15 digits."); }
    finally { setBusy(false); }
  }
  return <div className="min-h-screen pb-20 md:pb-0"><PublicHeader /><PageHero center overlap eyebrow="Enterprise plan" title="Tell us about" accent="your institution">Share a few details. Our team will call you, understand your needs and send you a plan and price made for you.{signedIn && <span className="mt-4 block text-sm text-night-foreground">We have filled in the details we already have. You can change anything before sending.</span>}</PageHero>
    <main className="mx-auto max-w-2xl px-4 pb-16 md:pb-24">
      {done ? <div className={`${HERO_CARD} p-6 sm:p-8`}><p className="flex items-center gap-2 font-semibold text-primary"><BadgeCheck />Thank you! Your enquiry is received.</p><p className="mt-2 text-sm text-muted-foreground">Our team will contact you soon on the email or mobile you shared.</p><Button asChild className="mt-4">{signedIn ? <Link to="/dashboard">Go to my account</Link> : <Link to="/">Back to home</Link>}</Button></div> :
      <form key={ver} onSubmit={onSubmit} className={`${HERO_CARD} grid gap-4 p-6 sm:grid-cols-2 sm:p-8`}>
        <label className="text-sm sm:col-span-2">Institution name<Input name="institution" defaultValue={pre.institution ?? ""} required minLength={2} maxLength={160} className="mt-1" /></label>
        <label className="text-sm">Your name<Input name="name" defaultValue={pre.name ?? ""} required minLength={2} maxLength={100} className="mt-1" /></label>
        <label className="text-sm">City<Input name="city" defaultValue={pre.city ?? ""} maxLength={100} className="mt-1" /></label>
        <label className="text-sm">Email<Input name="email" defaultValue={pre.email ?? ""} type="email" required maxLength={255} className="mt-1" /></label>
        <label className="text-sm">Mobile<Input name="mobile" defaultValue={pre.mobile ?? ""} type="tel" required placeholder="+91…" className="mt-1" /></label>
        <label className="text-sm">Number of branches / colleges<Input name="branches" type="number" min={1} className="mt-1" /></label>
        <label className="text-sm">Certificates needed per year<Input name="yearly" type="number" min={1} className="mt-1" /></label>
        <label className="text-sm sm:col-span-2">Anything else we should know?<textarea name="message" maxLength={1000} rows={4} className="mt-1 w-full rounded-2xl border bg-background p-3 text-sm" /></label>
        {msg && <p role="status" className="text-sm text-destructive sm:col-span-2">{msg}</p>}
        <Button type="submit" disabled={busy} className="sm:col-span-2">{busy && <LoaderCircle className="animate-spin" />}Send enquiry</Button>
      </form>}
    </main><div className="px-2 md:pb-2"><SiteFooter/></div><MobileBar /></div>;
}
