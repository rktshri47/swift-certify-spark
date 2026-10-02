import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import type { CertificateTemplate } from "@/lib/certificate-template";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { startCertificateDownload, verifyCertificateDownload, type IssuedCertificate } from "@/lib/certificate.functions";

export const Route = createFileRoute("/download")({
  head: () => ({ meta: [
    { title: "Download your certificate — CerGeMA" },
    { name: "description", content: "Verify your email with a one-time code and download your signed CerGeMA certificate." },
    { property: "og:title", content: "Download your certificate — CerGeMA" },
    { property: "og:description", content: "Verify your email with a one-time code and download your signed CerGeMA certificate." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DownloadPage,
});

function DownloadPage() {
  const start = useServerFn(startCertificateDownload);
  const verify = useServerFn(verifyCertificateDownload);
  const [id, setId] = useState(""); const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null); const [hint, setHint] = useState("");
  const [code, setCode] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [cert, setCert] = useState<IssuedCertificate | null>(null);
  const [template, setTemplate] = useState<CertificateTemplate | null>(null);

  async function send(e?: React.FormEvent) {
    e?.preventDefault(); setBusy(true); setMsg("");
    try { const r = await start({ data: { certificateId: id, email } });
      if (r.ok) { setChallengeId(r.challengeId); setHint(r.emailHint); setCode(""); setMsg(r.message); } else setMsg(r.message);
    } catch { setMsg("Check the certificate ID and email, then try again."); } finally { setBusy(false); }
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault(); if (!challengeId) return; setBusy(true); setMsg("");
    try { const r = await verify({ data: { certificateId: id, challengeId, code } });
      if (r.ok) { setCert(r.certificate); setTemplate(r.template ?? null); } else setMsg(r.message);
    } catch { setMsg("Something went wrong. Please try again."); } finally { setBusy(false); }
  }

  return <div className="min-h-screen pb-20"><PublicHeader /><main className="mx-auto max-w-3xl px-4 py-12 md:py-20">
    <div className="text-center"><span className="mx-auto grid size-14 place-items-center rounded-md bg-primary/10 text-primary"><BadgeCheck className="size-7" /></span>
      <p className="mt-6 text-sm font-semibold uppercase text-primary">Certificate vault</p>
      <h1 className="mt-2 font-display text-4xl font-semibold md:text-5xl">Your achievement, ready when you are.</h1>
      <p className="mx-auto mt-4 max-w-lg leading-7 text-muted-foreground">Enter your certificate ID and the email you registered with. We'll email you a 4-digit code.</p></div>

    {cert ? <div className="mt-10 space-y-4 rounded-md border bg-card p-5 shadow-xl sm:p-7">
      <h2 className="text-xl font-semibold">{cert.nameEnglish} — {cert.eventTitle}</h2>
      <CertificateRenderer participant={cert} template={template} />
      <Link to="/verify/$certificateId" params={{ certificateId: cert.certificateId }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">View public verification page <ArrowRight className="size-4" /></Link>
    </div> : !challengeId ? <form onSubmit={send} className="mt-10 space-y-4 rounded-md border bg-card p-5 shadow-xl sm:p-7">
      <div><label htmlFor="cid" className="text-sm font-semibold">Certificate ID</label>
        <Input id="cid" value={id} onChange={e => setId(e.target.value)} className="mt-2 h-12 font-mono uppercase" placeholder="CGM-2026-X8K9P" required /></div>
      <div><label htmlFor="em" className="text-sm font-semibold">Registered email</label>
        <Input id="em" type="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 h-12" placeholder="you@example.com" required /></div>
      <Button size="lg" type="submit" className="w-full" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : <Mail />}Email me a code</Button>
      {msg && <p className="text-sm text-destructive">{msg}</p>}
      <div className="flex items-start gap-3 rounded-md bg-muted/60 p-4"><LockKeyhole className="mt-0.5 size-5 shrink-0 text-primary" /><p className="text-xs leading-5 text-muted-foreground">Certificates are available to checked-in attendees. Your contact details are never shown publicly.</p></div>
    </form> : <form onSubmit={confirm} className="mt-10 space-y-4 rounded-md border bg-card p-5 shadow-xl sm:p-7">
      <p className="text-sm text-muted-foreground">{msg || `Code sent to ${hint}.`}</p>
      <InputOTP maxLength={4} value={code} onChange={setCode}><InputOTPGroup>{[0, 1, 2, 3].map(i => <InputOTPSlot key={i} index={i} />)}</InputOTPGroup></InputOTP>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy || code.length !== 4}>{busy && <LoaderCircle className="animate-spin" />}Open certificate</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void send()}>Send a new code</Button>
        <Button type="button" variant="ghost" onClick={() => { setChallengeId(null); setMsg(""); }}>Change details</Button></div>
    </form>}
  </main><MobileBar /></div>;
}
