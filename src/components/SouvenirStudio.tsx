import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookOpen, ExternalLink, Eye, ImagePlus, LoaderCircle, Lock, Plus, Save, Sparkles, Trash2, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { compileSouvenir, getSouvenir, getSouvenirPreview, polishMessage, saveSouvenir, unlockSouvenir, uploadSouvenirImage, type SouvenirConfig } from "@/lib/souvenir.functions";
import { mergeCommittee } from "@/lib/committee";
import { SouvenirBook, type SouvenirSnapshot } from "@/components/SouvenirBook";

type Msg = SouvenirConfig["messages"][number];
const toB64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });

export function SouvenirStudio({ eventId }: { eventId: string }) {
  const key = ["souvenir", eventId]; const qc = useQueryClient();
  const q = useQuery({ queryKey: key, queryFn: () => getSouvenir({ data: { eventId } }) });
  const [cfg, setCfg] = useState<SouvenirConfig | null>(null); const [previews, setPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(""); const [confirm, setConfirm] = useState(false);
  const [preview, setPreview] = useState<{ snapshot: SouvenirSnapshot; urls: Record<string, string> } | null>(null);
  useEffect(() => { if (q.data) { setCfg(q.data.config); setPreviews(q.data.previews); } }, [q.data]);
  if (q.isLoading || !cfg) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading souvenir…</p>;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">Souvenir could not be loaded.</p>;
  const d = q.data; const locked = d.locked;
  const set = (p: Partial<SouvenirConfig>) => setCfg({ ...cfg, ...p });
  const setMsg = (i: number, p: Partial<Msg>) => set({ messages: cfg.messages.map((m, j) => (j === i ? { ...m, ...p } : m)) });
  const move = (i: number, dir: -1 | 1) => { const a = [...cfg.messages]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; set({ messages: a }); };
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  async function upload(file: File, onRef: (ref: string) => void) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Use a JPG or PNG picture. For a PDF letter, save it as a picture first."); return; }
    if (file.size > 5_000_000) { toast.error("Picture is too large (max 5 MB)."); return; }
    setBusy("upload");
    try { const r = await uploadSouvenirImage({ data: { eventId, base64: await toB64(file), contentType: file.type as "image/png" } }); if (!r.ok) toast.error(r.message); else { setPreviews((p) => ({ ...p, [r.ref]: r.url })); onRef(r.ref); } }
    catch { toast.error("Upload failed"); } finally { setBusy(""); }
  }
  async function save(silent = false) {
    setBusy("save"); try { const r = await saveSouvenir({ data: { eventId, config: cfg! } }); if (!r.ok) { toast.error(r.message); return false; } if (!silent) toast.success("Saved"); await refresh(); return true; } catch { toast.error("Could not save"); return false; } finally { setBusy(""); }
  }
  async function openPreview() {
    if (!locked && !(await save(true))) return;
    setBusy("preview"); try { const r = await getSouvenirPreview({ data: { eventId } }); setPreview(r as any); } catch { toast.error("Preview could not open"); } finally { setBusy(""); }
  }

  const p = d.plan; const ready = p.includedIds.length - p.notReadyCount;
  return <div className="space-y-4">
    <div className="rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><BookOpen className="size-4 text-primary" />Souvenir book</h3>
        {d.published && <a href={`/events/${d.slug}/souvenir`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary">Open e-souvenir<ExternalLink className="size-3" /></a>}</div>
      <p className="mt-2 text-sm font-medium">Souvenir status: {ready} / {p.includedIds.length} abstracts ready{p.notReadyCount ? ` (${p.notReadyCount} need review)` : ""}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${p.includedIds.length ? (ready / p.includedIds.length) * 100 : 0}%` }} /></div>
      {locked ? <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><Lock className="size-4 text-primary" />Locked on {new Date(d.lockedAt!).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}. Readers see this version.
        <Button size="sm" variant="outline" disabled={!!busy} onClick={async () => { setBusy("unlock"); await unlockSouvenir({ data: { eventId } }); await refresh(); setBusy(""); toast.success("Unlocked — you can edit again. Only new abstracts will be charged next time."); }}><Unlock />Unlock to edit</Button></div>
      : <p className="mt-2 text-xs text-muted-foreground">{p.cost > 0 ? `${p.newIds.length} new abstracts × ${d.rate} credits = ${p.cost} credits (charged once). ` : "No new credits needed. "}Wallet: {d.balance} credits.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" disabled={!!busy || p.includedIds.length === 0} onClick={() => void openPreview()}>{busy === "preview" ? <LoaderCircle className="animate-spin" /> : <Eye />}Preview book</Button>
        {!locked && <Button disabled={!!busy || !p.canCompile} onClick={async () => { if (await save(true)) setConfirm(true); }}><Lock />Final Lock & Compile</Button>}
      </div>
      {!locked && !p.canCompile && <p className="mt-2 text-xs text-muted-foreground">{p.includedIds.length ? "Every included abstract must be green before you can compile." : "Accept some abstracts first."}</p>}
    </div>

    <fieldset disabled={locked} className="space-y-4 disabled:opacity-60">
      <div className="space-y-3 rounded-md border bg-card p-4"><h3 className="font-semibold">Cover & details</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Book title</Label><Input value={cfg.title} placeholder="Souvenir & Book of Abstracts" onChange={(e) => set({ title: e.target.value })} /></div>
          <div><Label>Sub-title / theme</Label><Input value={cfg.subtitle} onChange={(e) => set({ subtitle: e.target.value })} /></div>
          <div><Label>ISBN / ISSN (optional)</Label><Input value={cfg.isbn} onChange={(e) => set({ isbn: e.target.value })} /></div>
          <div><Label>Volume / issue (optional)</Label><Input value={cfg.volume} onChange={(e) => set({ volume: e.target.value })} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-3"><ImagePick label={cfg.coverRef ? "Change cover picture" : "Upload own cover (optional)"} onFile={(f) => void upload(f, (ref) => set({ coverRef: ref }))} />
          {cfg.coverRef && <><img src={previews[cfg.coverRef]} alt="" className="h-16 rounded border" /><Button size="sm" variant="ghost" onClick={() => set({ coverRef: null })}>Use designed cover</Button></>}</div>
        {d.enabled && <label className="flex items-center justify-between gap-3 text-sm"><span>Only include authors whose fee is paid<span className="block text-xs text-muted-foreground">No fee = no place in souvenir</span></span><Switch checked={cfg.onlyPaidAuthors} onCheckedChange={(v) => set({ onlyPaidAuthors: v })} /></label>}
      </div>

      <div className="space-y-3 rounded-md border bg-card p-4"><h3 className="font-semibold">Messages (in page order)</h3>
        {cfg.messages.map((m, i) => <div key={m.id} className="space-y-2 rounded-md border p-3">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">Page {i + 2} · {m.kind === "letterhead" ? "Signed letter (picture)" : "Message with photo"}</p>
            <div className="flex"><Button size="icon" variant="ghost" aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp /></Button><Button size="icon" variant="ghost" aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown /></Button><Button size="icon" variant="ghost" aria-label="Remove" onClick={() => set({ messages: cfg.messages.filter((_, j) => j !== i) })}><Trash2 /></Button></div></div>
          <div className="grid gap-2 sm:grid-cols-2"><Input placeholder="Name (e.g. Prof. A. K. Sharma)" value={m.name} onChange={(e) => setMsg(i, { name: e.target.value })} /><Input placeholder="Designation (e.g. Vice-Chancellor)" value={m.designation} onChange={(e) => setMsg(i, { designation: e.target.value })} /></div>
          {m.kind === "letterhead" ? <div className="flex flex-wrap items-center gap-3"><ImagePick label={m.imageRef ? "Change letter" : "Upload scanned letter (JPG/PNG)"} onFile={(f) => void upload(f, (ref) => setMsg(i, { imageRef: ref }))} />{m.imageRef && <img src={previews[m.imageRef]} alt="" className="h-20 rounded border" />}</div> : <>
            <Textarea rows={6} placeholder="Message text" value={m.text} onChange={(e) => setMsg(i, { text: e.target.value })} />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" disabled={!!busy || m.text.trim().length < 10} onClick={async () => { setBusy("polish" + i); try { const r = await polishMessage({ data: { eventId, text: m.text, name: m.name, designation: m.designation } }); if (r.ok) { setMsg(i, { text: r.text }); toast.success("Polished — please read it once"); } else toast.error(r.message); } catch { toast.error("AI Polish failed"); } setBusy(""); }}>{busy === "polish" + i ? <LoaderCircle className="animate-spin" /> : <Sparkles />}AI Polish</Button>
              <ImagePick label={m.photoRef ? "Change photo" : "Add photo"} onFile={(f) => void upload(f, (ref) => setMsg(i, { photoRef: ref }))} />{m.photoRef && <img src={previews[m.photoRef]} alt="" className="size-10 rounded-full object-cover" />}
            </div></>}
        </div>)}
        {cfg.messages.length < 15 && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => set({ messages: [...cfg.messages, { id: crypto.randomUUID().slice(0, 8), kind: "text", name: "", designation: "", text: "", photoRef: null, imageRef: null }] })}><Plus />Message with photo</Button>
          <Button size="sm" variant="outline" onClick={() => set({ messages: [...cfg.messages, { id: crypto.randomUUID().slice(0, 8), kind: "letterhead", name: "", designation: "", text: "", photoRef: null, imageRef: null }] })}><Plus />Signed letter (picture)</Button></div>}
      </div>

      <div className="space-y-3 rounded-md border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Organising committee</h3>{d.eventCommittee.length > 0 && !locked && <Button size="sm" variant="outline" onClick={() => { set({ committee: mergeCommittee(cfg.committee, d.eventCommittee) }); toast.success("Team from event settings added. Save to keep it."); }}>Fill from event settings</Button>}</div>
        {cfg.committee.map((c, i) => <div key={i} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]"><Input placeholder="Group (e.g. Patrons)" value={c.group} onChange={(e) => set({ committee: cfg.committee.map((x, j) => (j === i ? { ...x, group: e.target.value } : x)) })} />
          <Textarea rows={2} placeholder="One name per line" value={c.names} onChange={(e) => set({ committee: cfg.committee.map((x, j) => (j === i ? { ...x, names: e.target.value } : x)) })} />
          <Button size="icon" variant="ghost" aria-label="Remove group" onClick={() => set({ committee: cfg.committee.filter((_, j) => j !== i) })}><Trash2 /></Button></div>)}
        {cfg.committee.length < 15 && <Button size="sm" variant="outline" onClick={() => set({ committee: [...cfg.committee, { group: "", names: "" }] })}><Plus />Add group</Button>}
      </div>
      {!locked && <Button disabled={!!busy} onClick={() => void save()}>{busy === "save" ? <LoaderCircle className="animate-spin" /> : <Save />}Save souvenir</Button>}
    </fieldset>

    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>Final Lock & Compile</DialogTitle>
      <DialogDescription>{p.cost > 0 ? `${p.newIds.length} abstracts × ${d.rate} credits = ${p.cost} credits will be taken from your wallet, only once.` : "No credits will be taken — every abstract was already paid for."} The book will be locked and published online for readers.</DialogDescription></DialogHeader>
      <div className="flex gap-2"><Button className="flex-1" disabled={!!busy} onClick={async () => { setBusy("compile"); try { const r = await compileSouvenir({ data: { eventId, expectedCost: p.cost } }); if (r.ok) { toast.success(`Souvenir ready with ${r.count} abstracts${r.charged ? ` · ${r.charged} credits used` : ""}`); setConfirm(false); await refresh(); } else toast.error(r.message); } catch { toast.error("Could not compile"); } setBusy(""); }}>{busy === "compile" && <LoaderCircle className="animate-spin" />}Confirm & compile</Button><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button></div>
    </DialogContent></Dialog>

    <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}><DialogContent className="flex h-[90dvh] max-w-[900px] flex-col gap-3 overflow-hidden bg-muted p-3 sm:p-6"><DialogHeader className="shrink-0 pr-8 text-left"><DialogTitle>Book preview</DialogTitle><DialogDescription>This is how the souvenir will look. Nothing is charged for preview.</DialogDescription></DialogHeader>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">{preview && <SouvenirBook snapshot={preview.snapshot} urls={preview.urls} fileName={`${d.slug}-souvenir-draft.pdf`} />}</div></DialogContent></Dialog>
  </div>;
}

function ImagePick({ label, onFile }: { label: string; onFile: (f: File) => void }) {
  return <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm"><ImagePlus className="size-4" />{label}
    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} /></label>;
}
