import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, LoaderCircle } from "@/components/icons";
import { PublicHeader } from "@/components/PublicHeader";
import { HERO_CARD, PageHero } from "@/components/PageHero";
import { SiteFooter } from "@/components/home/SiteFooter";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmContactUpdate, startContactUpdate } from "@/lib/contact-update.functions";

export const Route = createFileRoute("/update-contact")({
  head: () => ({ meta: [
    { title: "Update your mobile number — CerGeMA" },
    { name: "description", content: "Changed your phone number? Update it on your CerGeMA registration using your Registration ID and email." },
    { property: "og:title", content: "Update your mobile number — CerGeMA" },
    { property: "og:description", content: "Securely move your CerGeMA registration to a new mobile number." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: UpdateContact,
});

function UpdateContact() {
  const start = useServerFn(startContactUpdate); const confirm = useServerFn(confirmContactUpdate);
  const [registrationId, setId] = useState(""); const [email, setEmail] = useState("");
  const [challengeId, setChallenge] = useState<string | null>(null); const [code, setCode] = useState(""); const [newMobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [done, setDone] = useState(false);

  async function send(e?: React.FormEvent) {
    e?.preventDefault(); setBusy(true); setMsg("");
    try { const r = await start({ data: { registrationId, email } }); setMsg(r.message); if (r.ok) setChallenge(r.challengeId); }
    catch { setMsg("Please check your Registration ID and email."); } finally { setBusy(false); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!challengeId) return; setBusy(true); setMsg("");
    try { const r = await confirm({ data: { registrationId, email, challengeId, code, newMobile } }); setMsg(r.message); if (r.ok) setDone(true); }
    catch { setMsg("Enter the 4-digit code and a valid mobile number, e.g. +919876543210."); } finally { setBusy(false); }
  }

  return <div className="min-h-screen pb-20 md:pb-0"><PublicHeader /><PageHero center overlap title="Update your" accent="mobile number">Changed your phone? Enter your Registration ID and the email you registered with. We'll email you a code to confirm it's you.</PageHero>
    <main className="mx-auto max-w-lg px-4 pb-16 md:pb-24">
      {done ? <div className={`${HERO_CARD} p-6 text-center`}><CheckCircle2 className="mx-auto size-10 text-primary" /><p className="mt-3 font-semibold">{msg}</p><p className="mt-1 text-sm text-muted-foreground">Your Registration ID and badge QR stay the same.</p></div>
      : !challengeId ? <form onSubmit={send} className={`${HERO_CARD} space-y-4 p-5 sm:p-8`}>
        <div className="space-y-1.5"><Label htmlFor="rid">Registration ID</Label><Input id="rid" required className="font-mono uppercase" placeholder="CGM-2026-XXXXX" value={registrationId} onChange={(e) => setId(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="em">Registered email</Label><Input id="em" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <Button className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Email me a code</Button>
      </form>
      : <form onSubmit={save} className={`${HERO_CARD} space-y-4 p-5 sm:p-8`}>
        <div className="space-y-1.5"><Label htmlFor="code">4-digit code from your email</Label><Input id="code" inputMode="numeric" maxLength={4} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></div>
        <div className="space-y-1.5"><Label htmlFor="mob">New mobile number</Label><Input id="mob" type="tel" required placeholder="+919876543210" value={newMobile} onChange={(e) => setMobile(e.target.value)} /></div>
        <Button className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Save new number</Button>
        <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => void send()}>Send a new code</Button>
      </form>}
      {msg && !done && <p role="status" className="mt-4 text-sm text-muted-foreground">{msg}</p>}
    </main><div className="px-2 md:pb-2"><SiteFooter/></div><MobileBar /></div>;
}
