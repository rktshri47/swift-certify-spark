import { useEffect, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { BookOpenText, Check, FileArrowUp, FileText, ImageSquare, QrCode, SealCheck } from "@phosphor-icons/react";

const TABS = [
  { id: "poster", label: "Poster", icon: ImageSquare },
  { id: "papers", label: "Papers", icon: FileArrowUp },
  { id: "souvenir", label: "Souvenir", icon: BookOpenText },
  { id: "certificate", label: "Certificate", icon: SealCheck },
] as const;

// Illustration only: labels and blank lines, never invented events, people or papers.
const FIELDS = [["Event name", "w-40"], ["Dates", "w-24"], ["Venue", "w-32"], ["Topic", "w-28"]] as const;
const PAPERS = ["Word", "PDF", "Word"];
const CONTENTS = ["w-28", "w-20", "w-24", "w-16"];
const Line = ({ className }: { className: string }) => <span aria-hidden className={`block h-2 rounded-full bg-current ${className}`}/>;

const enter = (i: number) => ({ animation: `demo-rise .5s cubic-bezier(.2,.7,.3,1) ${i * 110}ms both` });

function Poster() {
  return <div className="grid h-full items-center gap-6 sm:grid-cols-[9rem_1fr]">
    <div style={enter(0)} className="hidden aspect-[3/4] flex-col justify-between overflow-hidden bg-placard p-4 text-placard-foreground sm:flex">
      <span className="size-12 rounded-full border-[0.6rem] border-placard-accent/70"/>
      <div className="space-y-2.5"><Line className="w-20"/><Line className="w-14"/></div>
      <Line className="w-12 text-placard-accent"/>
    </div>
    <dl className="divide-y divide-night-foreground/15">{FIELDS.map(([k, v], i) => <div key={k} style={enter(i + 1)} className="flex items-center justify-between gap-3 py-3">
      <div><dt className="text-xs text-night-foreground/60">{k}</dt><dd className="mt-2"><Line className={`${v} opacity-80`}/></dd></div><Check className="size-4 shrink-0 text-ember"/>
    </div>)}</dl>
  </div>;
}

function Papers() {
  return <ul className="flex h-full flex-col justify-center divide-y divide-night-foreground/15">{PAPERS.map((kind, i) => <li key={i} style={enter(i)} className="flex items-center gap-4 py-4">
    <FileText className="size-6 shrink-0 text-ember"/><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{kind}</p><p className="mt-0.5 text-xs text-night-foreground/60">Title, authors and abstract filled in</p></div>
    <span className="hidden items-center gap-1 text-xs font-medium text-ember sm:flex"><Check className="size-3.5"/>Ready</span>
  </li>)}</ul>;
}

function Souvenir() {
  return <div className="flex h-full items-center justify-center"><div className="relative w-52">
    <div aria-hidden className="absolute inset-0 translate-x-4 rotate-6 bg-mint"/>
    <div style={enter(0)} className="relative aspect-[1/1.35] -rotate-2 bg-paper p-5 text-ink shadow-xl">
      <p className="text-lg font-bold tracking-tight">Contents</p>
      <ol className="mt-4 space-y-3">{CONTENTS.map((w, i) => <li key={w} style={enter(i + 1)} className="flex items-center justify-between gap-3 border-b border-ink/15 pb-3 pt-1"><Line className={`${w} opacity-70`}/><Line className="w-4 opacity-30"/></li>)}</ol>
    </div>
  </div></div>;
}

function Certificate() {
  return <div className="flex h-full items-center justify-center"><div style={enter(0)} className="w-full max-w-md bg-paper p-2 text-ink shadow-xl"><div className="border border-placard-accent/50 px-5 py-6 text-center">
    <p className="text-xs font-semibold text-ink-muted">Certificate of participation</p>
    <p style={enter(1)} className="mt-4 font-display text-3xl font-semibold">Participant name</p>
    <p style={enter(2)} className="mt-1 text-base">प्रतिभागी का नाम</p>
    <div className="mt-4 flex flex-col items-center gap-2 text-ink"><Line className="w-56 opacity-20"/><Line className="w-36 opacity-20"/></div>
    <div style={enter(3)} className="mt-5 flex items-center justify-between"><span className="flex items-center gap-1.5 text-xs font-semibold"><SealCheck weight="fill" className="size-4"/>Verified online</span><QrCode className="size-9"/></div>
  </div></div></div>;
}

const PANELS = { poster: Poster, papers: Papers, souvenir: Souvenir, certificate: Certificate };
type TabId = (typeof TABS)[number]["id"];

/* A small, illustrative tour of the four AI jobs. It moves on by itself until someone touches it. */
export function HeroDemo() {
  const [tab, setTab] = useState<TabId>("poster");
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setTab((c) => TABS[(TABS.findIndex((x) => x.id === c) + 1) % TABS.length]?.id ?? "poster"), 4500);
    return () => clearTimeout(t);
  }, [auto, tab]);
  const stop = () => setAuto(false);
  return <Tabs.Root value={tab} onValueChange={(v) => setTab(v as TabId)} onPointerEnter={stop} onPointerDown={stop} onFocusCapture={stop} className="overflow-hidden rounded-2xl border border-night-foreground/20 bg-night/70 text-night-foreground shadow-2xl backdrop-blur-xl">
    <Tabs.List aria-label="See what CerGeMA does" className="grid grid-cols-4 border-b border-night-foreground/15">{TABS.map(({ id, label, icon: Icon }) =>
      <Tabs.Trigger key={id} value={id} className="flex flex-col items-center gap-1.5 border-b-2 border-transparent px-1 py-4 text-xs font-medium text-night-foreground/65 outline-none transition-colors hover:text-night-foreground focus-visible:bg-night-foreground/10 data-[state=active]:border-ember data-[state=active]:text-ember sm:text-sm"><Icon weight="duotone" className="size-6"/>{label}</Tabs.Trigger>)}</Tabs.List>
    {TABS.map(({ id }) => { const Panel = PANELS[id]; return <Tabs.Content key={id} value={id} className="h-[22rem] p-5 outline-none sm:p-8"><Panel/></Tabs.Content>; })}
  </Tabs.Root>;
}
