import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Sparkles } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { generateEventCopy } from "@/lib/staff-data.functions";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { langInfo } from "@/lib/languages";

type Kind = "description" | "rules" | "invite" | "citation";
export type AiResult = { descriptions: Record<string, string>; text: string; cost?: number; balance?: number };
const costs: Record<Kind, number> = { description: 5, rules: 3, invite: 3, citation: 3 };
const titles: Record<Kind, string> = { description: "Write description with AI", rules: "Write rules with AI", invite: "Write WhatsApp invite with AI", citation: "Write citation with AI" };

export function AiWriter({ kind, eventTitle, organizationId, onApply, label, context, languages }: { languages?: string[]; kind: Kind; eventTitle: string; organizationId: string; onApply?: (r: AiResult) => void; label?: string; context?: string }) {
  const gen = useServerFn(generateEventCopy); const refreshCredits = useRefreshCredits();
  const [open, setOpen] = useState(false); const [notes, setNotes] = useState(""); const [audience, setAudience] = useState("Participant");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [res, setRes] = useState<AiResult | null>(null); const [copied, setCopied] = useState(false);
  async function run() {
    setBusy(true); setErr(""); setRes(null);
    try { const r = await gen({ data: { kind, keywords: notes, eventTitle, audience: kind === "citation" ? audience : "", organizationId, languages } }); if (r.ok) setRes(r); else setErr(r.message); }
    catch { setErr("The writing assistant could not answer. Please try again."); } finally { setBusy(false); refreshCredits(); }
  }
  const preview = res ? (kind === "description" ? Object.entries(res.descriptions ?? {}).map(([c, t]) => `[${langInfo(c).name}]\n${t}`).join("\n\n— — —\n\n") : (res.text ?? "")) : "";
  function onOpenChange(v: boolean) { if (v && context && !notes.trim()) setNotes(context); setOpen(v); }
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger asChild><Button type="button" size="sm" variant="outline"><Sparkles />{label ?? "AI"}</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-auto">
      <DialogHeader><DialogTitle>{titles[kind]}</DialogTitle></DialogHeader>
      {kind === "description" && languages && <div className="flex flex-wrap gap-1 text-xs">{languages.map((c) => <span key={c} className="rounded-sm bg-primary/10 px-2 py-0.5 text-primary">{langInfo(c).name}</span>)}</div>}
      {kind === "citation" && <Input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Winner, Runner-up, Volunteer…" />}
      {context && <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>Filled from your event details — add or remove anything.</span><Button type="button" size="sm" variant="ghost" onClick={() => setNotes(context)}>Refresh from event</Button></div>}
      <Textarea rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="A few keywords: topic, audience, highlights…" />
      <Button type="button" disabled={busy || notes.trim().length < 3} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{busy ? "Writing…" : `Generate (${costs[kind]} credits)`}</Button>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {res && <>{res.cost !== undefined && <p className="text-xs text-muted-foreground">{res.cost} credits used. Wallet balance: {res.balance}.</p>}<pre className="whitespace-pre-wrap rounded-2xl bg-muted p-3 font-sans text-sm">{preview}</pre>
        <div className="flex gap-2">
          {onApply && <Button type="button" onClick={() => { onApply(res); setOpen(false); }}>Use this</Button>}
          <Button type="button" variant="outline" onClick={() => { void navigator.clipboard.writeText(preview); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</Button>
        </div></>}
    </DialogContent>
  </Dialog>;
}
