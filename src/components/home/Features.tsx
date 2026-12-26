import { useRef, type CSSProperties } from "react";
import { motion } from "motion/react";
import { CurrencyInr, DeviceMobile, ImageSquare, PencilRuler, QrCode, Scan, SealCheck, Translate, UsersThree } from "@phosphor-icons/react";
import { BlurWords, Rise, useSeen } from "@/components/motion";
import logo from "@/assets/cergema-logo.webp";

const ease = [0.2, 0.7, 0.2, 1] as const;
const pop = (i: number) => ({ initial: { opacity: 0, y: 16, filter: "blur(6px)" }, whileInView: { opacity: 1, y: 0, filter: "blur(0px)" }, viewport: { once: true }, transition: { duration: 0.6, delay: 0.25 + i * 0.12, ease } });

function CertificateArt() {
  return <div className="relative h-40 w-60">{[2, 1, 0].map((n) => <motion.div key={n} initial={{ rotate: 0, x: 0 }} whileInView={{ rotate: (n - 1) * 7, x: (n - 1) * 22 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.3, ease }} className="absolute inset-x-6 inset-y-3 rounded-2xl border border-placard-accent/30 bg-paper p-4 text-ink shadow-lg">
    <div className="mx-auto h-1.5 w-16 rounded-full bg-placard-accent/70"/><div className="mx-auto mt-4 h-2.5 w-28 rounded-full bg-ink/75"/><div className="mx-auto mt-3 h-1.5 w-32 rounded-full bg-ink/15"/><div className="mx-auto mt-1.5 h-1.5 w-20 rounded-full bg-ink/15"/><SealCheck weight="fill" className="absolute bottom-2.5 right-3 size-6 text-ember"/>
  </motion.div>)}</div>;
}
function LanguageArt() {
  return <div className="flex w-60 flex-col gap-2 text-center text-lg font-medium">{["Participant name", "प्रतिभागी का नाम", "অংশগ্রহণকারীর নাম"].map((t, i) => <motion.p key={t} {...pop(i)} className={`rounded-xl border px-4 py-2 ${i === 1 ? "scale-105 border-transparent bg-foreground text-background shadow-lg" : "bg-card"}`}>{t}</motion.p>)}</div>;
}
function QrArt() {
  return <div className="relative rounded-2xl border bg-card p-4 shadow-lg"><QrCode className="size-28" weight="light"/><span aria-hidden className="absolute inset-x-2 h-0.5 rounded-full bg-ember shadow-[0_0_18px_4px_var(--ember)]" style={{ animation: "scan-beam 3s ease-in-out infinite" }}/></div>;
}
function DesignerArt() {
  const box = useRef<HTMLDivElement>(null);
  const piece = "absolute cursor-grab touch-none rounded-lg border-2 border-dashed border-ember bg-card shadow-md active:cursor-grabbing";
  return <div ref={box} className="relative h-44 w-full max-w-sm overflow-hidden rounded-xl border bg-paper [background-image:radial-gradient(oklch(0.2_0.03_258/0.13)_1px,transparent_1px)] [background-size:16px_16px]">
    <motion.div drag dragConstraints={box} dragMomentum={false} initial={{ x: 0, y: 0 }} whileInView={{ x: [0, 22, 0], y: [0, 10, 0] }} viewport={{ once: true }} transition={{ duration: 1.6, delay: 0.5 }} className={`${piece} left-6 top-5 p-2`}><img src={logo} alt="" draggable={false} className="size-9"/></motion.div>
    <motion.div drag dragConstraints={box} dragMomentum={false} className={`${piece} bottom-5 right-6 px-5 py-2`}><span className="pointer-events-none font-accent text-2xl text-foreground">Signature</span></motion.div>
    <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center"><div className="mx-auto h-2.5 w-32 rounded-full bg-ink/70"/><div className="mx-auto mt-2.5 h-1.5 w-24 rounded-full bg-ink/20"/></div>
  </div>;
}
function GateArt() {
  const [ref, seen] = useSeen<HTMLDivElement>(); const N = 27; const on = 21;
  return <div ref={ref} className="relative h-36 w-72"><svg viewBox="0 0 280 145" className="size-full" aria-hidden>{Array.from({ length: N }, (_, i) => { const a = Math.PI * (1 - i / (N - 1)); const x = (r: number) => (140 + r * Math.cos(a)).toFixed(2); const y = (r: number) => (138 - r * Math.sin(a)).toFixed(2);
    return <line key={i} x1={x(100)} y1={y(100)} x2={x(126)} y2={y(126)} strokeWidth="5" strokeLinecap="round" className={`transition-[stroke] duration-300 ${seen && i < on ? "stroke-ember" : "stroke-border"}`} style={{ transitionDelay: `${300 + i * 45}ms` }}/>; })}</svg>
    <Scan weight="duotone" className="absolute bottom-1 left-1/2 size-16 -translate-x-1/2 text-primary"/></div>;
}
function FeesArt() {
  return <div className="flex h-36 w-60 items-end gap-2.5">{[42, 58, 36, 72, 54, 88, 100].map((h, i) => <span key={i} className="relative h-full flex-1 overflow-hidden rounded-full bg-border/60"><motion.span initial={{ height: "0%" }} whileInView={{ height: `${h}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.25 + i * 0.07, ease }} className="absolute inset-x-0 bottom-0 rounded-full bg-linear-to-t from-placard-accent to-ember"/></span>)}</div>;
}
function CodeArt() {
  return <div className="flex gap-2.5">{["•", "•", "•", "•"].map((d, i) => <span key={i} className="grid h-16 w-13 place-items-center rounded-xl border bg-card font-display text-2xl font-semibold shadow-sm"><motion.span {...pop(i * 2)}>{d}</motion.span></span>)}</div>;
}
function TeamArt() {
  return <div className="flex w-60 flex-col gap-2">{[["C", "Coordinator", "bg-placard text-placard-foreground"], ["V", "Volunteer", "bg-mint text-ink"], ["V", "Volunteer", "bg-placard-soft text-ink"]].map(([l, r, c], i) => <motion.div key={i} {...pop(i)} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm"><span className={`grid size-8 place-items-center rounded-full font-semibold ${c}`}>{l}</span>{r}<span className="ml-auto size-2 rounded-full bg-ember"/></motion.div>)}</div>;
}

const FEATURES = [
  { icon: ImageSquare, art: CertificateArt, title: "Print-ready certificates", text: "Sharp enough to frame, light enough to share on WhatsApp." },
  { icon: Translate, art: LanguageArt, title: "English + your language", text: "Names and text in Hindi and other Indian languages, side by side." },
  { icon: QrCode, art: QrArt, title: "Real or fake? Scan to check", text: "Each certificate has a QR code that proves it is genuine — for life." },
  { icon: PencilRuler, art: DesignerArt, title: "Easy certificate designer", text: "Pick a design, drag your logos and signatures into place. Done." },
  { icon: Scan, art: GateArt, title: "Gate entry on any phone", text: "Scan entry passes at the door, even with weak internet." },
  { icon: CurrencyInr, art: FeesArt, title: "Registration & fee collection", text: "Free or paid events, all from one shareable link." },
  { icon: DeviceMobile, art: CodeArt, title: "Safe sign-in on mobile & email", text: "Participants confirm with a one-time code. No passwords to forget." },
  { icon: UsersThree, art: TeamArt, title: "Your team, your roles", text: "Invite coordinators and volunteers to help run each event." },
];

/* The feature icons ride a slowly turning wheel; only its top half shows. */
function Orbit() {
  const spin = (name: string): CSSProperties => ({ animation: `${name} 60s linear infinite` });
  return <div aria-hidden className="relative mx-auto mt-10 h-44 max-w-3xl overflow-hidden [mask-image:linear-gradient(#000_55%,transparent)] sm:h-64"><div className="absolute left-1/2 top-8 size-[24rem] -translate-x-1/2 sm:size-[36rem]">
    <div className="size-full rounded-full border bg-linear-to-b from-placard/60 to-transparent to-45%" style={spin("orbit-turn")}>{FEATURES.map(({ icon: Icon, title }, i) => { const a = (i / FEATURES.length) * 2 * Math.PI; return <span key={title} className="absolute -ml-6 -mt-6 sm:-ml-8 sm:-mt-8" style={{ left: `${50 + 50 * Math.sin(a)}%`, top: `${50 - 50 * Math.cos(a)}%` }}><span className="key-button grid size-12 place-items-center rounded-2xl bg-card text-primary sm:size-16" style={spin("orbit-back")}><Icon weight="duotone" className="size-6 sm:size-8"/></span></span>; })}</div>
  </div></div>;
}

export function Features() {
  return <section className="rounded-3xl bg-card px-4 py-16 sm:px-8 md:py-24">
    <h2 className="mx-auto max-w-2xl text-center text-4xl font-semibold leading-[1.08] md:text-5xl"><BlurWords text="Everything an event needs, in" accent="one place." accentClass="text-primary"/></h2>
    <Orbit/>
    <div className="mx-auto mt-4 grid max-w-7xl gap-3 md:grid-cols-6">{FEATURES.map(({ art: Art, title, text }, i) => <Rise key={title} delay={(i % 3) * 0.08} className={i === 3 || i === 4 ? "md:col-span-3" : "md:col-span-3 lg:col-span-2"}>
      <article className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border bg-background"><div className="grid h-60 place-items-center px-5"><Art/></div><div className="p-6 pt-0"><h3 className="text-xl font-semibold">{title}</h3><p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p></div></article></Rise>)}</div>
  </section>;
}
