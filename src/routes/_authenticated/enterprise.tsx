import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { BadgeCheck, LoaderCircle } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitEnterpriseEnquiry } from "@/lib/enterprise.functions";

export const Route = createFileRoute("/_authenticated/enterprise")({
  head: () => ({ meta: [{ title: "Enterprise enquiry | CerGeMA" }, { name: "description", content: "Tell us about your institution and we will prepare an Enterprise plan for you." }, { property: "og:title", content: "CerGeMA Enterprise enquiry" }, { property: "og:description", content: "Enterprise plans for universities and large networks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: EnterprisePage,
});

function EnterprisePage() {
  const submit = useServerFn(submitEnterpriseEnquiry);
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
  return <div className="min-h-screen pb-24"><PublicHeader />
    <main className="mx-auto max-w-2xl px-4 py-10">
      <p className="text-sm font-semibold uppercase text-primary">Enterprise plan</p>
      <h1 className="mt-1 font-display text-3xl font-semibold">Tell us about your institution</h1>
      <p className="mt-2 text-muted-foreground">Share a few details. Our team will call you, understand your needs and send you a plan and price made for you.</p>
      {done ? <div className="mt-8 rounded-md border bg-card p-6"><p className="flex items-center gap-2 font-semibold text-primary"><BadgeCheck />Thank you! Your enquiry is received.</p><p className="mt-2 text-sm text-muted-foreground">Our team will contact you soon on the email or mobile you shared.</p><Button asChild className="mt-4"><Link to="/dashboard">Go to my account</Link></Button></div> :
      <form onSubmit={onSubmit} className="mt-8 grid gap-4 rounded-md border bg-card p-6 sm:grid-cols-2">
        <label className="text-sm sm:col-span-2">Institution name<Input name="institution" required minLength={2} maxLength={160} className="mt-1" /></label>
        <label className="text-sm">Your name<Input name="name" required minLength={2} maxLength={100} className="mt-1" /></label>
        <label className="text-sm">City<Input name="city" maxLength={100} className="mt-1" /></label>
        <label className="text-sm">Email<Input name="email" type="email" required maxLength={255} className="mt-1" /></label>
        <label className="text-sm">Mobile<Input name="mobile" type="tel" required placeholder="+91…" className="mt-1" /></label>
        <label className="text-sm">Number of branches / colleges<Input name="branches" type="number" min={1} className="mt-1" /></label>
        <label className="text-sm">Certificates needed per year<Input name="yearly" type="number" min={1} className="mt-1" /></label>
        <label className="text-sm sm:col-span-2">Anything else we should know?<textarea name="message" maxLength={1000} rows={4} className="mt-1 w-full rounded-md border bg-background p-3 text-sm" /></label>
        {msg && <p role="status" className="text-sm text-destructive sm:col-span-2">{msg}</p>}
        <Button type="submit" disabled={busy} className="sm:col-span-2">{busy && <LoaderCircle className="animate-spin" />}Send enquiry</Button>
      </form>}
    </main><MobileBar /></div>;
}
