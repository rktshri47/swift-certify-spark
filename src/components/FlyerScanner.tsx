import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileScan, LoaderCircle } from "lucide-react";
import { extractEventFromFlyer } from "@/lib/staff-data.functions";

export type FlyerEvent = {
  title: string; eventType: "in_person" | "virtual" | "hybrid" | null; startDate: string; endDate: string; venueName: string;
  speakers: { name: string; role: string }[]; schedule: { time: string; title: string }[]; rules: string; highlights: string;
};
const types = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}

export function FlyerScanner({ organizationId, onExtract }: { organizationId: string; onExtract: (e: FlyerEvent) => void }) {
  const scan = useServerFn(extractEventFromFlyer);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [drag, setDrag] = useState(false);
  async function handle(file: File) {
    const type = types.find((t) => t === file.type);
    if (!type) return setMsg("Use a PDF or a picture (PNG, JPG, WebP). For Word files, save as PDF first.");
    if (file.size > 5 * 1024 * 1024) return setMsg("The file must be under 5 MB.");
    setBusy(true); setMsg("");
    try {
      const r = await scan({ data: { organizationId, fileName: file.name, contentType: type, base64: await toBase64(file) } });
      if (!r.ok) return setMsg(r.message);
      onExtract(r.event);
      setMsg(`Details filled in from "${file.name}". Please check them. ${r.cost} credits used, wallet balance: ${r.balance}.`);
    } catch { setMsg("The flyer could not be read. Please try again."); } finally { setBusy(false); }
  }
  return <section>
    <label
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f && !busy) void handle(f); }}
      className={`flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-4 text-sm transition-colors ${drag ? "border-primary bg-primary/5" : "bg-card"}`}>
      {busy ? <LoaderCircle className="size-6 shrink-0 animate-spin text-primary" /> : <FileScan className="size-6 shrink-0 text-primary" />}
      <span><strong>{busy ? "Reading your flyer…" : "Have a flyer or brochure?"}</strong><br /><span className="text-muted-foreground">Drop a PDF or poster picture here, or click to choose. AI fills in the event details (5 credits).</span></span>
      <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void handle(f); e.target.value = ""; }} />
    </label>
    {msg && <p className="mt-2 text-sm text-muted-foreground" role="status">{msg}</p>}
  </section>;
}
