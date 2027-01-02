import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ImageOff, LoaderCircle, Sparkles, Trash2, Upload } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PictureFitControls, usePictureSize } from "@/components/PictureFitControls";
import { CENTRED, coverStyle, pictureWarning, type PictureFit } from "@/lib/picture-fit";
import { copyEventCoverFromLink, generateEventCover, uploadEventCover } from "@/lib/staff-data.functions";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { AiColours, chosenColours, NO_COLOURS, type AiColourChoice } from "@/components/AiColours";

type Props = { organizationId: string; value: string; previewUrl?: string | undefined; details: string; fit: PictureFit | null; onFit: (v: PictureFit) => void; onChange: (ref: string, previewUrl: string) => void };

export function CoverImageStudio({ organizationId, value, previewUrl, details, fit, onFit, onChange }: Props) {
  const upload = useServerFn(uploadEventCover); const generate = useServerFn(generateEventCover); const copyLink = useServerFn(copyEventCoverFromLink);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [broken, setBroken] = useState(false);
  const [prompt, setPrompt] = useState(details); const [link, setLink] = useState(value.startsWith("asset:") ? "" : value);
  const [colours, setColours] = useState<AiColourChoice>(NO_COLOURS);
  const [linkProblem, setLinkProblem] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = value.startsWith("asset:") ? previewUrl ?? "" : value;
  const size = usePictureSize(shown); const warning = size && pictureWarning(size, 16 / 9, 1200, fit ?? CENTRED);
  const refreshCredits = useRefreshCredits();
  useEffect(() => setBroken(false), [shown]);
  useEffect(() => setLink(value.startsWith("asset:") ? "" : value), [value]);

  async function onFile(f: File | undefined) {
    if (!f) return; setMsg("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setMsg("Please choose a JPG, PNG or WebP picture.");
    if (f.size > 5 * 1024 * 1024) return setMsg("The picture must be under 5 MB.");
    setBusy(true);
    try {
      const base64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });
      const r = await upload({ data: { organizationId, contentType: f.type as "image/png", base64 } });
      if (r.ok) { onChange(r.ref, r.url); setMsg("Uploaded. Remember to save the event."); } else setMsg(r.message);
    } catch { setMsg("The picture could not be uploaded."); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function onLink() {
    if (busy || !link.trim()) return;
    setBusy(true); setMsg(""); setLinkProblem("");
    try {
      const r = await copyLink({ data: { organizationId, link: link.trim() } });
      if (r.ok) { onChange(r.ref, r.url); setMsg("Picture added. Remember to save the event."); } else setLinkProblem(r.message);
    } catch { setLinkProblem("The picture could not be brought from this link. Please try again, or upload it instead."); } finally { setBusy(false); }
  }

  async function onGenerate() {
    setBusy(true); setMsg("");
    try {
      const r = await generate({ data: { organizationId, details: prompt, colours: chosenColours(colours) } });
      if (r.ok) { onChange(r.ref, r.url); setMsg(`Banner ready. ${r.cost} credits used, ${r.balance} left. Remember to save the event.`); } else setMsg(r.message);
    } catch { setMsg("The banner could not be made. Please try again."); } finally { setBusy(false); refreshCredits(); }
  }

  return <section>
    <div className=" aspect-[16/7] overflow-hidden rounded-2xl border bg-muted">
      {shown && !broken ? <img src={shown} alt="Cover preview" className="size-full object-cover" style={coverStyle(fit)} onError={() => setBroken(true)} />
        : <div className="grid size-full place-items-center text-sm text-muted-foreground"><span className="flex items-center gap-2"><ImageOff className="size-4" />{broken ? <span className="text-destructive">This picture could not be loaded. Add another one below.</span> : "No cover picture yet — the default picture will be shown."}</span></div>}
    </div>
    {shown && !broken && <div className="mt-3"><PictureFitControls value={fit ?? CENTRED} onChange={onFit} /></div>}
    {warning === "zoomed" && <p role="status" className="mt-2 text-xs font-medium text-destructive">Zoomed in too far, so it may look blurry. Zoom out a little.</p>}
    {size && warning === "small" && <p role="status" className="mt-2 text-xs font-medium text-destructive">This picture is small ({size.width} × {size.height} px), so it may look blurry as a banner. Use one at least 1600 px wide{fit && fit.zoom > 1 ? ", or zoom out" : ""}.</p>}
    <Tabs defaultValue="upload" className="mt-4">
      <TabsList><TabsTrigger value="upload">Upload</TabsTrigger><TabsTrigger value="ai">Make with AI</TabsTrigger><TabsTrigger value="link">Web link</TabsTrigger></TabsList>
      <TabsContent value="upload" className="pt-3">
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}
          className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-sm text-muted-foreground hover:border-primary">
          <Upload className="size-5 text-primary" />Drop a picture here or click to choose (JPG, PNG, WebP, under 5 MB). Wide pictures look best.
        </button>
      </TabsContent>
      <TabsContent value="ai" className="space-y-3 pt-3">
        <p className="text-sm text-muted-foreground">The AI makes a wide banner from your event details. You can edit the details below.</p>
        <Textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <AiColours value={colours} onChange={setColours} disabled={busy} />
        <p className="text-xs text-muted-foreground">AI does not draw real logos. If your event has brand rules, upload your own banner.</p>
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => setPrompt(details)}>Refresh from event</Button>
          <Button type="button" disabled={busy || prompt.trim().length < 3} onClick={onGenerate}><Sparkles />{value ? "Make a new banner" : "Make banner"} (5 credits)</Button></div>
      </TabsContent>
      <TabsContent value="link" className="space-y-2 pt-3">
        <Input inputMode="url" maxLength={2000} aria-label="Picture link" aria-invalid={Boolean(linkProblem)} placeholder="https://…/picture.jpg" value={link} onChange={(e) => { setLink(e.target.value); setLinkProblem(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onLink(); } }} />
        {linkProblem && <p role="alert" className="text-sm text-destructive">{linkProblem}</p>}
        <p className="text-xs text-muted-foreground">Use a direct picture link (JPG, PNG or WebP, under 5 MB). Google Drive or Canva share links usually don't work — upload the picture instead.</p>
        <Button type="button" size="sm" variant="outline" disabled={busy || !link.trim()} onClick={() => void onLink()}>{busy && <LoaderCircle className="animate-spin" />}{busy ? "Getting picture…" : "Use this link"}</Button>
      </TabsContent>
    </Tabs>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {busy && <LoaderCircle className="size-4 animate-spin text-primary" />}
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      {value && <Button type="button" variant="ghost" size="sm" className="ms-auto" onClick={() => { onChange("", ""); setMsg(""); }}><Trash2 />Remove picture</Button>}
    </div>
  </section>;
}
