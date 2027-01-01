import { eventDateRange } from "@/lib/event-dates";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BadgeCheck, Clock3, Download, LoaderCircle, LockKeyhole, Mail } from "@/components/icons";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { PublicHeader } from "@/components/PublicHeader";
import { HERO_CARD, PageHero } from "@/components/PageHero";
import { SiteFooter } from "@/components/home/SiteFooter";
import { MobileBar } from "@/components/MobileBar";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import type { CertificateTemplate } from "@/lib/certificate-template";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { issueCertificate, startCertificateDownload, verifyCertificateDownload, type CertificateListItem, type IssuedCertificate } from "@/lib/certificate.functions";

export const Route = createFileRoute("/download")({
  validateSearch: (s) => z.object({ id: z.string().max(24).optional() }).parse({ id: typeof s["id"] === "string" ? s["id"] : undefined }),
  head: () => ({ meta: [
    { title: "Download your certificate — Utsara" },
    { name: "description", content: "Use your Registration ID or registered email and a one-time code to download your signed Utsara certificates." },
    { property: "og:title", content: "Download your certificate — Utsara" },
    { property: "og:description", content: "Use your Registration ID or registered email and a one-time code to download your signed Utsara certificates." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DownloadPage,
});

type Mode = "email" | "id";

function DownloadPage() {
  const start = useServerFn(startCertificateDownload);
  const verify = useServerFn(verifyCertificateDownload);
  const issue = useServerFn(issueCertificate);
  const [mode, setMode] = useState<Mode>("email"); const [value, setValue] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null); const [hint, setHint] = useState("");
  const [code, setCode] = useState(""); const [busy, setBusy] = useState<string | null>(null); const [msg, setMsg] = useState("");
  const [items, setItems] = useState<CertificateListItem[] | null>(null);
  const [cert, setCert] = useState<IssuedCertificate | null>(null);
  const [template, setTemplate] = useState<CertificateTemplate | null>(null);
  const lookup = { mode, value } as const;
  const search = Route.useSearch();
  useEffect(() => { if (search.id) { setMode("id"); setValue(search.id.toUpperCase()); } }, [search.id]);
  useEffect(() => {
    if (window.location.hash !== "#certificate-search" || challengeId || items || cert) return;
    const field = document.getElementById("certificate-search");
    if (!(field instanceof HTMLElement)) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [challengeId, items, cert]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault(); setBusy("send"); setMsg("");
    try { const r = await start({ data: lookup });
      if (r.ok) { setChallengeId(r.challengeId); setHint(r.emailHint); setCode(""); setMsg(r.message); } else setMsg(r.message);
    } catch { setMsg(mode === "email" ? "Enter a valid email address." : "Check the Registration ID and try again."); } finally { setBusy(null); }
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault(); if (!challengeId) return; setBusy("verify"); setMsg("");
    try { const r = await verify({ data: { lookup, challengeId, code } });
      if (r.ok) setItems(r.items); else setMsg(r.message);
    } catch { setMsg("Something went wrong. Please try again."); } finally { setBusy(null); }
  }
  async function open(id: string) {
    if (!challengeId) return; setBusy(id); setMsg("");
    try { const r = await issue({ data: { lookup, challengeId, participantId: id } });
      if (r.ok) { setCert(r.certificate); setTemplate(r.template ?? null); } else setMsg(r.message);
    } catch { setMsg("Something went wrong. Please try again."); } finally { setBusy(null); }
  }
  function reset() { setChallengeId(null); setItems(null); setCert(null); setMsg(""); setCode(""); }

  const card = `${HERO_CARD} space-y-4 p-5 sm:p-8`;
  return <div className="min-h-screen pb-20 md:pb-0"><PublicHeader /><PageHero center overlap eyebrow="Certificate vault" title="Your achievement," accent="ready when you are.">Use your registered email to see all your certificates, or your Registration ID for one event. We'll send a 4-digit code to your email and mobile.</PageHero><main className="mx-auto max-w-2xl px-4 pb-16 md:pb-24">

    {cert ? <div className={card}>
      <Button variant="ghost" size="sm" onClick={() => setCert(null)}><ArrowLeft />Back to my certificates</Button>
      <h2 className="text-xl font-semibold">{cert.nameEnglish} — {cert.eventTitle}</h2>
      <CertificateRenderer participant={cert} template={template} />
      <Link to="/verify/$certificateId" params={{ certificateId: cert.certificateId }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">View public verification page <ArrowRight className="size-4" /></Link>
    </div> : items ? <div className={card}>
      <div className="flex items-center"><h2 className="mr-auto text-xl font-semibold">Your certificates</h2><Button variant="ghost" size="sm" onClick={reset}>Start over</Button></div>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No registrations were found.</p> :
        <ul className="divide-y rounded-2xl border">{items.map(i => <li key={i.participantId} className="flex flex-wrap items-center gap-3 p-4">
          <div className="mr-auto min-w-0"><p className="font-semibold">{i.eventTitle}</p>
            <p className="text-sm text-muted-foreground">{i.organizationName} · {eventDateRange(i.eventDate, i.eventEndDate)}</p>
            <p className="mt-1 font-mono text-xs text-muted-foreground">{i.registrationId} · {i.name}</p></div>
          {i.status === "fee_pending" ? <Button asChild size="sm"><Link to="/pay/$registrationId" params={{ registrationId: i.registrationId }}>Pay{i.feeDue ? ` ₹${i.feeDue}` : ""} to unlock</Link></Button>
            : i.status === "ready" ? <Button size="sm" disabled={!!busy} onClick={() => void open(i.participantId)}>{busy === i.participantId ? <LoaderCircle className="animate-spin" /> : <Download />}Open certificate</Button>
            : <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"><Clock3 className="size-3" />{i.status === "event_not_completed" ? "Available after the event ends" : "Not checked in"}</span>}
        </li>)}</ul>}
      {msg && <p className="text-sm text-destructive">{msg}</p>}
    </div> : !challengeId ? <form onSubmit={send} className={card}>
      <Tabs value={mode} onValueChange={(v) => { setMode(v as Mode); setValue(""); setMsg(""); }}>
        <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="email">Registered email</TabsTrigger><TabsTrigger value="id">Registration ID</TabsTrigger></TabsList></Tabs>
      <div><label htmlFor="certificate-search" className="text-sm font-semibold">{mode === "email" ? "Registered email" : "Registration ID"}</label>
        <Input id="certificate-search" type={mode === "email" ? "email" : "text"} value={value} onChange={e => setValue(e.target.value)} className={`mt-2 h-12 ${mode === "id" ? "font-mono uppercase" : ""}`} placeholder={mode === "email" ? "you@example.com" : "CGM-2026-X8K9P"} required /></div>
      <Button size="lg" type="submit" className="w-full" disabled={!!busy}>{busy ? <LoaderCircle className="animate-spin" /> : <Mail />}Email me a code</Button>
      {msg && <p className="text-sm text-destructive">{msg}</p>}
      <div className="flex items-start gap-3 rounded-2xl bg-muted/60 p-4"><LockKeyhole className="mt-0.5 size-5 shrink-0 text-primary" /><p className="text-xs leading-5 text-muted-foreground">{mode === "id" ? "The code goes to the email used for that registration. " : ""}Already-issued certificates can be opened here, even if the event is private. New certificates are available to checked-in attendees after the event ends. Your contact details are never shown publicly.</p></div>
    </form> : <form onSubmit={confirm} className={card}>
      <p className="text-sm text-muted-foreground">{msg || `Code sent to ${hint}.`}</p>
      <InputOTP maxLength={4} value={code} onChange={setCode}><InputOTPGroup>{[0, 1, 2, 3].map(i => <InputOTPSlot key={i} index={i} />)}</InputOTPGroup></InputOTP>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!!busy || code.length !== 4}>{busy && <LoaderCircle className="animate-spin" />}Continue</Button>
        <Button type="button" variant="outline" disabled={!!busy} onClick={() => void send()}>Send a new code</Button>
        <Button type="button" variant="ghost" onClick={reset}>Change details</Button></div>
    </form>}
  </main><div className="px-2 md:pb-2"><SiteFooter/></div><MobileBar /></div>;
}
