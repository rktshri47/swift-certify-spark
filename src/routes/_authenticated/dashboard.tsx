import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CalendarDays, Clock3, Download, LoaderCircle, LogOut, MapPin, QrCode, ShieldCheck, X } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import { Button } from "@/components/ui/button";
import { getMyAccount, openMyCertificate, type IssuedCertificate, type MyRegistration } from "@/lib/certificate.functions";
import type { CertificateTemplate } from "@/lib/certificate-template";
import { useSignOut } from "@/hooks/use-session";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "My account — CerGeMA" },
    { name: "description", content: "Your CerGeMA role, upcoming events, entry passes and certificates in one place." },
    { property: "og:title", content: "My account — CerGeMA" },
    { property: "og:description", content: "Your upcoming events, entry passes and certificates." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

const ROLE_LABEL: Record<string, string> = { platform_admin: "Platform admin", org_admin: "Organization admin", event_manager: "Event manager", volunteer: "Volunteer" };
const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Dashboard() {
  const fetchAccount = useServerFn(getMyAccount);
  const open = useServerFn(openMyCertificate);
  const signOut = useSignOut();
  const q = useQuery({ queryKey: ["my-account"], queryFn: () => fetchAccount() });
  const [pass, setPass] = useState<MyRegistration | null>(null);
  const [cert, setCert] = useState<{ c: IssuedCertificate; t: CertificateTemplate | null } | null>(null);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState("");

  async function openCert(id: string) {
    setBusy(id); setMsg("");
    try { const r = await open({ data: { participantId: id } }); if (r.ok) setCert({ c: r.certificate, t: r.template ?? null }); else setMsg(r.message); }
    catch { setMsg("Something went wrong. Please try again."); } finally { setBusy(""); }
  }

  const data = q.data;
  const regs = data?.registrations ?? [];
  const upcoming = regs.filter((r) => !r.isCompleted);
  const past = regs.filter((r) => r.isCompleted);
  const isStaff = (data?.roles.length ?? 0) > 0;

  return <div className="min-h-screen pb-24"><PublicHeader /><main className="mx-auto max-w-4xl px-4 py-8 md:py-12">
    <section className="rounded-md border bg-card p-5 sm:p-7">
      <p className="text-sm font-semibold uppercase text-primary">My CerGeMA</p>
      <h1 className="mt-1 break-all font-display text-2xl font-semibold sm:text-3xl">{data?.email ?? "Your account"}</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        {isStaff ? data!.roles.map((r, i) => <span key={i} className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><ShieldCheck className="size-3.5" />{ROLE_LABEL[r.role] ?? r.role}{r.organization ? ` · ${r.organization}` : ""}</span>)
          : <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-medium"><BadgeCheck className="size-3.5" />Participant</span>}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {[{ l: "Upcoming", v: upcoming.length }, { l: "Attended", v: regs.filter((r) => r.checkedIn).length }, { l: "Certificates", v: regs.filter((r) => r.issued).length }].map((s) => <div key={s.l} className="rounded-md border p-3"><p className="text-2xl font-semibold">{s.v}</p><p className="text-xs text-muted-foreground">{s.l}</p></div>)}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {isStaff && <Button asChild><Link to="/admin"><Building2 />Open staff workspace</Link></Button>}
        <Button variant="outline" onClick={() => void signOut()}><LogOut />Sign out</Button>
      </div>
    </section>

    {msg && <p role="alert" className="mt-4 rounded-md bg-muted p-3 text-sm">{msg}</p>}

    {cert ? <section className="mt-6 space-y-4 rounded-md border bg-card p-5">
      <Button variant="ghost" size="sm" onClick={() => setCert(null)}><ArrowLeft />Back</Button>
      <h2 className="text-xl font-semibold">{cert.c.eventTitle}</h2>
      <CertificateRenderer participant={cert.c} template={cert.t} />
      <Link to="/verify/$certificateId" params={{ certificateId: cert.c.certificateId }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Public verification page <ArrowRight className="size-4" /></Link>
    </section> : q.isLoading ? <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading your events…</p>
    : q.isError ? <p role="alert" className="mt-8 text-sm text-destructive">Your account details could not be loaded.</p> : <>
      <Section title="Upcoming events" empty="You have no upcoming registrations." items={upcoming} render={(r) => <>
        <Button size="sm" onClick={() => setPass(r)}><QrCode />Entry pass</Button>
        <Button asChild size="sm" variant="ghost"><Link to="/events/$slug" params={{ slug: r.eventSlug }}>Details</Link></Button>
      </>} />
      <Section title="My certificates" empty="Certificates appear here after events you attended end." items={past} render={(r) => r.checkedIn
        ? <Button size="sm" disabled={!!busy} onClick={() => void openCert(r.participantId)}>{busy === r.participantId ? <LoaderCircle className="animate-spin" /> : <Download />}{r.issued ? "Open certificate" : "Get certificate"}</Button>
        : <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"><Clock3 className="size-3" />Not checked in</span>} />
    </>}
  </main>
  {pass && <PassDialog reg={pass} onClose={() => setPass(null)} />}
  <MobileBar /></div>;
}

function Section({ title, empty, items, render }: { title: string; empty: string; items: MyRegistration[]; render: (r: MyRegistration) => React.ReactNode }) {
  return <section className="mt-8"><h2 className="font-display text-xl font-semibold">{title}</h2>
    {items.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{empty}</p> :
      <ul className="mt-3 divide-y rounded-md border bg-card">{items.map((r) => <li key={r.participantId} className="flex flex-wrap items-center gap-3 p-4">
        <div className="mr-auto min-w-0"><p className="font-semibold">{r.eventTitle}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><Building2 className="size-3.5" />{r.organizationName}</span><span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{fmt(r.startDate)}</span>{r.venue && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{r.venue}</span>}</p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">{r.registrationId} · {r.name}</p></div>
        <div className="flex gap-2">{render(r)}</div></li>)}</ul>}
  </section>;
}

function PassDialog({ reg, onClose }: { reg: MyRegistration; onClose: () => void }) {
  const [src, setSrc] = useState("");
  useEffect(() => { void import("qrcode").then((m) => m.default.toDataURL(reg.registrationId, { margin: 1, width: 480 })).then(setSrc); }, [reg.registrationId]);
  return <div role="dialog" aria-modal="true" aria-label="Entry pass" className="fixed inset-0 z-[60] grid place-items-center bg-background/80 p-4 backdrop-blur" onClick={onClose}>
    <div className="w-full max-w-sm rounded-md border bg-card p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-end"><Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}><X /></Button></div>
      <p className="text-sm font-semibold uppercase text-primary">Entry pass</p>
      <h3 className="mt-1 font-display text-xl font-semibold">{reg.eventTitle}</h3>
      <p className="text-sm text-muted-foreground">{reg.name}</p>
      <div className="mx-auto mt-5 aspect-square w-64 rounded-md bg-card p-2">{src ? <img src={src} alt="Entry QR code" className="size-full" /> : <LoaderCircle className="mx-auto mt-24 animate-spin" />}</div>
      <p className="mt-4 font-mono text-lg font-semibold tracking-widest">{reg.registrationId}</p>
      <p className="mt-1 text-xs text-muted-foreground">Show this at the gate to check in.</p>
    </div></div>;
}
