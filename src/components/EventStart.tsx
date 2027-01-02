import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Sparkles, Copy, FileScan, Pencil, ArrowRight, ArrowLeft, Award, CalendarDays } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FlyerScanner, type FlyerEvent } from "./FlyerScanner";
import { generateEventPlan } from "@/lib/staff-data.functions";
import type { PlannerBrief } from "@/lib/event-planning";
import { CertificateBatchFields } from "./CertificateBatchFields";
import { certificateBatchSchema, localCertificateToday, type CertificateBatch } from "@/lib/certificate-batch";
import { VoiceInput } from "./VoiceInput";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { INDIAN_CITIES } from "@/lib/indian-cities";
import { isPastDay } from "@/lib/event-dates";

type Mode = "import" | "ai" | "copy" | "manual";
export function EventStart({ organizationId, events, onExtract, onPlan, onCopy, onBusy, onContinue, onBatch, completed, fullBlocked = false, onUpgrade }: {
  organizationId: string; events: { id: string; title: string }[];
  onExtract: (event: FlyerEvent, pictures: Record<string, string>) => void;
  /** `titleSuggested` is true when the description gave no name and the AI made one up. */
  onPlan: (event: FlyerEvent, descriptions: Record<string, string>, titleSuggested: boolean) => void;
  onCopy: (id: string) => Promise<void>; onBusy: (value: boolean) => void;
  onContinue: (hasImport?: boolean) => void; completed: boolean;
  /** Saves the batch's purpose and dates, then opens People. */
  onBatch: (title: string, details: CertificateBatch) => Promise<string | null>;
  /** The pilot event is used and no Event Pass is left: a full event opens the plans instead. Certificate Lite is never blocked. */
  fullBlocked?: boolean; onUpgrade?: () => void;
}) {
  const [mode, setMode] = useState<Mode | null>(null); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [source, setSource] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  // First choice: certificates only, or a full event (which then offers the four ways to plan it).
  const [kind, setKind] = useState<"batch" | "full" | null>(null); const [batchTitle, setBatchTitle] = useState("");
  const [batch, setBatch] = useState<CertificateBatch>({ purpose: "participation", issueDate: "", validUntil: null });
  useEffect(() => { setBatch((b) => b.issueDate ? b : { ...b, issueDate: localCertificateToday() }); }, []);
  const inputStep = kind === "batch" || (mode !== null && mode !== "manual");
  async function makeBatch() {
    const parsed = certificateBatchSchema.safeParse(batch);
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Please check the dates."); return; }
    setBusy(true); onBusy(true); setMessage("");
    try { const problem = await onBatch(batchTitle, parsed.data); if (problem) setMessage(problem); }
    catch { setMessage("Could not create this. Please try again."); }
    finally { setBusy(false); onBusy(false); }
  }
  useEffect(() => { if (!completed) { setMode(null); setMessage(""); } }, [completed]);
  useEffect(() => { if (!completed) heading.current?.focus({ preventScroll: true }); }, [mode, kind, completed]);
  const [brief, setBrief] = useState<Omit<PlannerBrief, "organizationId">>({ topic: "", kind: "conference", format: "in_person", days: 1, city: "", audience: "", startDate: "", feeNotes: "", acceptPapers: false });
  // What is in the Days box while typing; the plan itself always holds a whole number from 1 to 7.
  const [daysText, setDaysText] = useState("1");
  const generate = useServerFn(generateEventPlan); const refreshCredits = useRefreshCredits();
  const update = <K extends keyof typeof brief>(key: K, value: (typeof brief)[K]) => setBrief((b) => ({ ...b, [key]: value }));
  async function run() {
    setBusy(true); onBusy(true); setMessage("");
    try {
      if (mode === "copy") { await onCopy(source); onContinue(); }
      else { const r = await generate({ data: { ...brief, organizationId } }); if (!r.ok) setMessage(r.message); else { onPlan(r.event, r.descriptions, r.titleSuggested); onContinue(); } }
    } catch { setMessage("Could not complete this. Your fields have not changed."); }
    finally { setBusy(false); onBusy(false); if (mode === "ai") refreshCredits(); }
  }
  return <section className="event-start-slides" aria-label="Create event">
    <div className="event-start-pane event-start-choices" data-active={!inputStep && !completed} inert={inputStep || completed} aria-hidden={inputStep || completed}>
      <div className="mb-4 flex items-center gap-3">{kind === "full" && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setKind(null); setMessage(""); }}><ArrowLeft />Back</Button>}
        <h2 ref={!inputStep ? heading : undefined} tabIndex={-1} className="min-w-0 text-lg font-semibold outline-none">{kind === "full" ? "Start with" : "What do you need?"}</h2></div>
      {kind !== "full" && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {([
          { id: "batch", label: "Certificate Lite", purpose: "Free to start · Direct certificates", description: "Add names or upload a spreadsheet and issue verified certificates. Print or download without a public page or online registration.", examples: "Sports & competitions · Awards & elections · Completed workshops", note: "No Event Pass needed. Monthly free allowance, then wallet credits.", icon: Award },
          { id: "full", label: "Full event", purpose: "Registration, fees & souvenir", description: "Create a public event page, collect fees online and issue verified certificates. Accept papers and publish a print-ready souvenir or abstract book as needed.", examples: "Conferences & seminars · Paid workshops · Fests & webinars", note: fullBlocked ? "An Event Pass or eligible plan is needed to continue." : "Uses your free pilot event, an Event Pass or an eligible plan.", icon: CalendarDays },
        ] as const).map((k) => <Button key={k.id} type="button" variant="outline" disabled={busy} onClick={() => { setMessage(""); if (k.id === "full" && fullBlocked) { onUpgrade?.(); return; } setKind(k.id); }} className={`h-auto items-start justify-start gap-3 whitespace-normal p-4 text-left hover:border-primary ${k.id === "full" ? "border-primary/30 bg-primary/5 hover:bg-primary/10" : ""}`}>
          <k.icon aria-hidden="true" className="mt-1 size-6 shrink-0 text-primary" />
          <span className="flex min-w-0 flex-1 flex-col self-stretch font-normal">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-base font-semibold text-foreground">{k.label}</span>{k.id === "full" && <span className="text-xs font-medium text-primary">All-in-one</span>}</span>
            <span className="mt-1 block text-sm font-medium text-primary">{k.purpose}</span>
            <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{k.description}</span>
            <span className="mt-3 block text-xs leading-relaxed text-muted-foreground"><span className="font-medium text-foreground">Best for: </span>{k.examples}</span>
            <span className="mt-auto block pt-3 text-xs leading-relaxed text-muted-foreground">{k.note}</span>
          </span>
          <ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
        </Button>)}
      </div>}
      <div hidden={kind !== "full"} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {([{ id: "ai", label: "Plan with AI", icon: Sparkles }, { id: "import", label: "Brochure / Link", icon: FileScan }, { id: "copy", label: "Copy event", icon: Copy }, { id: "manual", label: "Plan yourself", icon: Pencil }] as const).map((m) => <Button key={m.id} type="button" variant="outline" disabled={busy || (m.id === "copy" && !events.length)} onClick={() => { setMode(m.id); setMessage(""); if (m.id === "manual") onContinue(); }} className="h-auto min-h-20 justify-start gap-3 whitespace-normal p-4 text-left hover:border-primary">
          <m.icon className="size-5 shrink-0 text-primary" /><span className="min-w-0 flex-1 font-medium">{m.label}{m.id === "copy" && !events.length && <span className="mt-1 block text-xs font-normal text-muted-foreground">No past events</span>}</span><ArrowRight className="size-4 shrink-0 text-muted-foreground" />
        </Button>)}
      </div>
    </div>
    <div className="event-start-pane event-start-inputs" data-active={inputStep && (!completed || mode === "import")} inert={!inputStep || (completed && mode !== "import")} aria-hidden={!inputStep || (completed && mode !== "import")}>
      <div className={completed ? "hidden" : "mb-5 flex items-center gap-3"}>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { if (kind === "batch") setKind(null); setMode(null); setMessage(""); }}><ArrowLeft />Back</Button>
        <h2 ref={inputStep ? heading : undefined} tabIndex={-1} className="min-w-0 text-lg font-semibold outline-none">{kind === "batch" ? "Certificate Lite" : mode === "ai" ? "Plan with AI" : mode === "import" ? "Brochure / Link" : "Copy event"}</h2>
      </div>
    {kind === "batch" && <div className="space-y-3">
      <CertificateBatchFields title={batchTitle} value={batch} onTitle={setBatchTitle} onChange={setBatch} voice disabled={busy || completed} />
      <Button type="button" disabled={busy || batchTitle.trim().length < 3 || !batch.issueDate} onClick={() => void makeBatch()}>{busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}{busy ? "Creating…" : "Add names"}</Button>
    </div>}
    <div hidden={kind === "batch" || mode !== "import"}><FlyerScanner organizationId={organizationId} resultOnly={completed} onBusy={(value) => { setBusy(value); onBusy(value); }} onExtract={onExtract} onComplete={() => onContinue(true)} /></div>
    {kind !== "batch" && mode === "ai" && <div className="space-y-3">
      <div className="space-y-1"><div className="flex items-baseline justify-between gap-3"><label htmlFor="event-idea" className="text-sm font-medium">Describe your event</label><span className="text-xs tabular-nums text-muted-foreground">{brief.topic.length} / 1500</span></div>
        <VoiceInput field="event idea" value={brief.topic} onChange={(text) => update("topic", text)} maxLength={1500} disabled={busy || completed}>
          <Textarea id="event-idea" value={brief.topic} maxLength={1500} rows={6} placeholder="Name, topic and what will happen — e.g. a two-day workshop for teachers" onChange={(e) => update("topic", e.target.value)} />
        </VoiceInput>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1 text-sm">Type<Select value={brief.kind} onValueChange={(v) => update("kind", v as PlannerBrief["kind"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="conference">Conference</SelectItem><SelectItem value="workshop">Workshop</SelectItem><SelectItem value="sports">Sports</SelectItem><SelectItem value="cultural">Cultural</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></label>
        <label className="space-y-1 text-sm">Format<Select value={brief.format} onValueChange={(v) => update("format", v as PlannerBrief["format"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="in_person">In person</SelectItem><SelectItem value="virtual">Online</SelectItem><SelectItem value="hybrid">Hybrid</SelectItem></SelectContent></Select></label>
        <label className="space-y-1 text-sm">Days<Input aria-label="Days" type="number" min={1} max={7} value={daysText} onFocus={(e) => e.target.select()} onBlur={() => setDaysText(String(brief.days))} onChange={(e) => { setDaysText(e.target.value); update("days", Math.max(1, Math.min(7, Math.floor(Number(e.target.value)) || 1))); }} /><span className="block text-xs text-muted-foreground">1 to 7 days</span></label>
        <label className="space-y-1 text-sm">City<Input aria-label="City" list="event-planning-cities" placeholder="Choose or type a city" value={brief.city} maxLength={160} onChange={(e) => update("city", e.target.value)} /></label>
      </div>
      <datalist id="event-planning-cities">{INDIAN_CITIES.map((city) => <option key={city} value={city} />)}</datalist>
      <details><summary className="cursor-pointer text-sm text-muted-foreground">More details</summary><div className="mt-3 space-y-3">
        <label className="block space-y-1 text-sm">Audience<Input placeholder="College students, faculty, researchers" value={brief.audience} maxLength={200} onChange={(e) => update("audience", e.target.value)} /></label>
        <label className="block space-y-1 text-sm">Start date<Input type="date" value={brief.startDate} onChange={(e) => update("startDate", e.target.value)} />{isPastDay(brief.startDate) && <span role="alert" className="block text-xs font-medium text-destructive">This date has already passed. Please check it.</span>}</label>
        <label className="block space-y-1 text-sm">Fees (optional)<Input placeholder="Student ₹200, Faculty ₹500" value={brief.feeNotes} maxLength={500} onChange={(e) => update("feeNotes", e.target.value)} /></label>
        <label className="flex items-center justify-between gap-3 text-sm">Accept papers<Switch checked={brief.acceptPapers} onCheckedChange={(v) => update("acceptPapers", v)} /></label>
      </div></details>
      <Button type="button" disabled={busy || brief.topic.trim().length < 3} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />} {busy ? "Planning…" : "Plan & Continue"}</Button><span className="ml-3 text-xs text-muted-foreground">5 credits</span>
    </div>}
    {kind !== "batch" && mode === "copy" && <div className="space-y-3"><Select value={source} onValueChange={setSource}><SelectTrigger className="w-full min-w-0" aria-label="Past event"><SelectValue placeholder="Select past event" /></SelectTrigger><SelectContent>{events.map((e) => <SelectItem key={e.id} value={e.id}>{e.title}</SelectItem>)}</SelectContent></Select><Button type="button" disabled={busy || !source} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" /> : <Copy />}Copy & Continue</Button></div>}
    {message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}
    </div>
  </section>;
}