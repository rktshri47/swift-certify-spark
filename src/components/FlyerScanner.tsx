import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileScan, Link2, LoaderCircle } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { extractEventFromFlyer, applyIntakeLogo } from "@/lib/staff-data.functions";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { intakeSummary, type IntakeEvent } from "@/lib/event-intake";

export type FlyerEvent = IntakeEvent;
const types = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
type Source = { kind: "file"; fileName: string; contentType: (typeof types)[number]; base64: string } | { kind: "url"; url: string };

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}

export function FlyerScanner({ organizationId, onExtract, onComplete, onBusy, resultOnly = false }: { organizationId: string; onExtract: (e: FlyerEvent, pictures: Record<string, string>) => void; onComplete?: () => void; onBusy?: (busy: boolean) => void; resultOnly?: boolean }) {
  const scan = useServerFn(extractEventFromFlyer); const refreshCredits = useRefreshCredits();
  const [busy, setBusy] = useState<"file" | "url" | null>(null); const [msg, setMsg] = useState(""); const [drag, setDrag] = useState(false); const [url, setUrl] = useState("");
  const [found, setFound] = useState<{ chips: string[]; notes: string[] } | null>(null);
  const saveLogo = useServerFn(applyIntakeLogo); const [logo, setLogo] = useState<{ ref: string; url: string; state: "new" | "saving" | "saved" } | null>(null);
  async function keepLogo() {
    if (!logo) return; setLogo({ ...logo, state: "saving" });
    try { const r = await saveLogo({ data: { organizationId, ref: logo.ref } }); setLogo({ ...logo, state: r.ok ? "saved" : "new" }); if (!r.ok) setMsg(r.message); }
    catch { setLogo({ ...logo, state: "new" }); setMsg("The logo could not be saved."); }
  }
  async function run(source: Source, label: string) {
    setBusy(source.kind); onBusy?.(true); setMsg(""); setFound(null); setLogo(null);
    try {
      const r = await scan({ data: { organizationId, source } });
      if (!r.ok) return setMsg(r.message);
      onExtract(r.event, r.pictures);
      const logoUrl = r.logoRef ? r.pictures[r.logoRef] : undefined;
      if (r.logoRef && logoUrl) setLogo({ ref: r.logoRef, url: logoUrl, state: "new" });
      setFound({ chips: intakeSummary(r.event), notes: r.event.notes });
      setMsg(`Filled in from ${label}. Please check everything before saving. ${r.cost} credits used, wallet balance: ${r.balance}.`);
      onComplete?.();
    } catch { setMsg("This could not be read. Please try again."); } finally { setBusy(null); onBusy?.(false); refreshCredits(); }
  }
  async function handle(file: File) {
    const type = types.find((t) => t === file.type);
    if (!type) return setMsg("Use a PDF or a picture (PNG, JPG, WebP). For Word files, save as PDF first.");
    if (file.size > 5 * 1024 * 1024) return setMsg("The file must be under 5 MB.");
    await run({ kind: "file", fileName: file.name, contentType: type, base64: await toBase64(file) }, `"${file.name}"`);
  }
  const readLink = () => { if (url.trim() && !busy) void run({ kind: "url", url: url.trim() }, "the web page"); };
  return <section className="space-y-2">
    <div hidden={resultOnly} className="space-y-2">
    <label
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f && !busy) void handle(f); }}
      className={`flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed p-4 text-sm transition-colors ${drag ? "border-primary bg-primary/5" : "bg-card"}`}>
      {busy === "file" ? <LoaderCircle className="size-6 shrink-0 animate-spin text-primary" /> : <FileScan className="size-6 shrink-0 text-primary" />}
      <span><strong>{busy === "file" ? "Reading your brochure…" : "Have a brochure or event web page?"}</strong><br /><span className="text-muted-foreground">Drop a PDF or poster picture here, or paste the link below. AI fills in dates, fees, committee, paper themes and more (5 credits). From a link it also brings speaker photos and logos.</span></span>
      <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void handle(f); e.target.value = ""; }} />
    </label>
    <div className="flex gap-2">
      <div className="relative min-w-0 flex-1"><Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="url" inputMode="url" aria-label="Event web page link" placeholder="https://college.edu/seminar-2027" className="h-11 bg-card pl-9" value={url} disabled={!!busy} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); readLink(); } }} /></div>
      <Button type="button" variant="outline" className="h-11 shrink-0" disabled={!!busy || !url.trim()} onClick={readLink}>{busy === "url" ? <LoaderCircle className="animate-spin" /> : null}{busy === "url" ? "Reading…" : "Read link"}</Button>
    </div>
    </div>
    {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
    {found && (found.chips.length > 0 || found.notes.length > 0) && <div className="rounded-2xl border bg-card p-3 text-sm">
      {found.chips.length > 0 && <><p className="font-medium">Found and filled in</p><ul className="mt-2 flex flex-wrap gap-1.5">{found.chips.map((c) => <li key={c} className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{c}</li>)}</ul></>}
      {found.notes.length > 0 && <><p className={`font-medium ${found.chips.length ? "mt-3" : ""}`}>Not filled in — please add where needed</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{found.notes.map((n) => <li key={n}>{n}</li>)}</ul></>}
    </div>}
    {logo && <div className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-sm">
      <img src={logo.url} alt="Logo found on the page" className="size-12 shrink-0 rounded-md border bg-background object-contain" />
      <span className="mr-auto min-w-0"><span className="block font-medium">{logo.state === "saved" ? "Logo saved" : "Logo found"}</span><span className="block text-xs text-muted-foreground">{logo.state === "saved" ? "It is now your organization's logo." : "Use it as your organization's logo?"}</span></span>
      {logo.state !== "saved" && <Button type="button" size="sm" variant="outline" disabled={logo.state === "saving"} onClick={() => void keepLogo()}>{logo.state === "saving" ? <LoaderCircle className="animate-spin" /> : null}Use logo</Button>}
    </div>}
  </section>;
}
