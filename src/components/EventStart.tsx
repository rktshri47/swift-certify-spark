import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Sparkles, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FlyerScanner, type FlyerEvent } from "./FlyerScanner";
import { generateEventPlan } from "@/lib/staff-data.functions";
import type { PlannerBrief } from "@/lib/event-planning";

type Mode = "import" | "ai" | "copy" | "manual";
export function EventStart({ organizationId, events, onExtract, onPlan, onCopy, onBusy }: {
  organizationId: string; events: { id: string; title: string }[];
  onExtract: (event: FlyerEvent, pictures: Record<string, string>) => void;
  onPlan: (event: FlyerEvent, descriptions: Record<string, string>) => void;
  onCopy: (id: string) => Promise<void>; onBusy: (value: boolean) => void;
}) {
  const [mode, setMode] = useState<Mode>("ai"); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [source, setSource] = useState("");
  const [brief, setBrief] = useState<Omit<PlannerBrief, "organizationId">>({ topic: "", kind: "conference", format: "in_person", days: 1, city: "", audience: "", startDate: "", feeNotes: "", acceptPapers: false });
  const generate = useServerFn(generateEventPlan);
  const update = <K extends keyof typeof brief>(key: K, value: (typeof brief)[K]) => setBrief((b) => ({ ...b, [key]: value }));
  async function run() {
    setBusy(true); onBusy(true); setMessage("");
    try {
      if (mode === "copy") { await onCopy(source); setMessage("Copied. Choose new dates before saving."); }
      else { const r = await generate({ data: { ...brief, organizationId } }); if (!r.ok) setMessage(r.message); else { onPlan(r.event, r.descriptions); setMessage(`Draft filled · ${r.cost} credits used. Not saved yet.`); } }
    } catch { setMessage("Could not complete this. Your fields have not changed."); }
    finally { setBusy(false); onBusy(false); }
  }
  return <section className="space-y-4 border-b pb-5">
    <h2 className="text-lg font-semibold">Start with</h2>
    <RadioGroup aria-label="Start with" value={mode} disabled={busy} onValueChange={(v) => { setMode(v as Mode); setMessage(""); }} className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {([{ id: "import", label: "Brochure / Link" }, { id: "ai", label: "Plan with AI" }, { id: "copy", label: "Copy event" }, { id: "manual", label: "Plan yourself" }] as const).map((m) => <label key={m.id} htmlFor={`start-${m.id}`} className={`flex items-center gap-3 text-sm ${m.id === "copy" && !events.length ? "text-muted-foreground" : "cursor-pointer"}`}><RadioGroupItem id={`start-${m.id}`} value={m.id} disabled={busy || (m.id === "copy" && !events.length)} />{m.label}{m.id === "copy" && !events.length && <span className="text-xs">(No past events)</span>}</label>)}
    </RadioGroup>
    {mode === "import" && <FlyerScanner organizationId={organizationId} onExtract={onExtract} />}
    {mode === "ai" && <div className="space-y-3">
      <label className="block space-y-1 text-sm font-medium">Topic / idea<Textarea aria-label="Topic / idea" value={brief.topic} maxLength={1500} rows={3} placeholder="A two-day workshop on digital learning for teachers" onChange={(e) => update("topic", e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1 text-sm">Type<Select value={brief.kind} onValueChange={(v) => update("kind", v as PlannerBrief["kind"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="conference">Conference</SelectItem><SelectItem value="workshop">Workshop</SelectItem><SelectItem value="sports">Sports</SelectItem><SelectItem value="cultural">Cultural</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></label>
        <label className="space-y-1 text-sm">Format<Select value={brief.format} onValueChange={(v) => update("format", v as PlannerBrief["format"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="in_person">In person</SelectItem><SelectItem value="virtual">Online</SelectItem><SelectItem value="hybrid">Hybrid</SelectItem></SelectContent></Select></label>
        <label className="space-y-1 text-sm">Days<Input aria-label="Days" type="number" min={1} max={7} value={brief.days} onChange={(e) => update("days", Math.max(1, Math.min(7, Number(e.target.value) || 1)))} /></label>
        <label className="space-y-1 text-sm">City<Input aria-label="City" value={brief.city} maxLength={160} onChange={(e) => update("city", e.target.value)} /></label>
      </div>
      <details><summary className="cursor-pointer text-sm text-muted-foreground">More details</summary><div className="mt-3 space-y-3">
        <label className="block space-y-1 text-sm">Audience<Input value={brief.audience} maxLength={200} onChange={(e) => update("audience", e.target.value)} /></label>
        <label className="block space-y-1 text-sm">Start date<Input type="date" value={brief.startDate} onChange={(e) => update("startDate", e.target.value)} /></label>
        <label className="block space-y-1 text-sm">Fees (optional)<Input placeholder="Student ₹200, Faculty ₹500" value={brief.feeNotes} maxLength={500} onChange={(e) => update("feeNotes", e.target.value)} /></label>
        <label className="flex items-center justify-between gap-3 text-sm">Accept papers<Switch checked={brief.acceptPapers} onCheckedChange={(v) => update("acceptPapers", v)} /></label>
      </div></details>
      <Button type="button" disabled={busy || brief.topic.trim().length < 3} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />} {busy ? "Planning…" : "Plan & Fill"}</Button><span className="ml-3 text-xs text-muted-foreground">5 credits</span>
    </div>}
    {mode === "copy" && <div className="flex flex-wrap gap-3"><Select value={source} onValueChange={setSource}><SelectTrigger className="min-w-0 flex-1" aria-label="Past event"><SelectValue placeholder="Select past event" /></SelectTrigger><SelectContent>{events.map((e) => <SelectItem key={e.id} value={e.id}>{e.title}</SelectItem>)}</SelectContent></Select><Button type="button" disabled={busy || !source} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" /> : <Copy />}Copy</Button></div>}
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
  </section>;
}