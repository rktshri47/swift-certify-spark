import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Eraser, LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { aiCertificateBackground } from "@/lib/template.functions";

function toBase64(file: File) {
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(file); });
}

/** AI tools (5 credits each): clean an existing certificate into a blank template, or design a new border. */
export function AiBackgroundStudio({ eventId, orientation, suggestion, onDone }: {
  eventId: string; orientation: "landscape" | "portrait"; suggestion: string; onDone: (ref: string, url: string) => void;
}) {
  const run = useServerFn(aiCertificateBackground);
  const [prompt, setPrompt] = useState(suggestion);
  const [busy, setBusy] = useState<"" | "clean" | "border">("");
  const [msg, setMsg] = useState("");

  async function go(mode: "clean" | "border", file?: File) {
    try {
      if (file && (file.type === "application/pdf" || /\.pdf$/i.test(file.name))) { const { pdfFirstPageToImage } = await import("@/lib/pdf-to-image"); file = await pdfFirstPageToImage(file); }
      if (file) { const { fitUnderLimit } = await import("@/lib/photo-shrink"); file = await fitUnderLimit(file); }
    } catch { return setMsg("Could not read this file. Please export it as PNG or JPG."); }
    if (file && !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return setMsg("Use a PNG, JPG, WebP or PDF file.");
    if (file && file.size > 3 * 1024 * 1024) return setMsg("Pictures must be under 3 MB.");
    setBusy(mode); setMsg("");
    try {
      const r = await run({ data: { eventId, mode, orientation, prompt: mode === "border" ? prompt : "", ...(file ? { contentType: file.type as "image/png", base64: await toBase64(file) } : {}) } });
      if (!r.ok) return setMsg(r.message);
      onDone(r.ref, r.url);
      setMsg(`Done. ${r.cost} credits used, ${r.balance} left. Check the preview, then save the design.`);
    } catch { setMsg("The AI tool could not finish. No credits were taken."); } finally { setBusy(""); }
  }

  return <div className="space-y-4">
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-sm font-semibold">Clean an old certificate</p>
      <p className="text-xs text-muted-foreground">Upload any certificate you like. AI removes the old name, dates and signatures and keeps the border.</p>
      <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed p-3 text-sm ${busy ? "pointer-events-none opacity-60" : ""}`}>
        {busy === "clean" ? <LoaderCircle className="size-4 animate-spin" /> : <Eraser className="size-4" />}{busy === "clean" ? "Cleaning… (about 20 seconds)" : "Choose certificate · 5 credits"}
        <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void go("clean", f); e.target.value = ""; }} />
      </label>
    </div>
    <p className="text-xs text-muted-foreground">Credits are only taken when a design is made.</p>
    {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
  </div>;
}
