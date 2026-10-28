import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SignatureCleaner } from "@/components/SignatureCleaner";
import { getEventTemplate, saveOrgSignatories, uploadTemplateImage, type Signatory } from "@/lib/template.functions";

function toBase64(file: File) {
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(file); });
}

/** Organization-wide list of people who sign certificates. Saved once here; ticked by name in the certificate designer. */
export function SignatoryVault({ eventId }: { eventId: string }) {
  const fetchTpl = useServerFn(getEventTemplate); const saveLib = useServerFn(saveOrgSignatories); const upload = useServerFn(uploadTemplateImage); const qc = useQueryClient();
  const q = useQuery({ queryKey: ["signatories", eventId], queryFn: () => fetchTpl({ data: { eventId } }) });
  const [list, setList] = useState<Signatory[]>([]); const [signed, setSigned] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<{ name: string; title: string; imageUrl: string | null }>({ name: "", title: "", imageUrl: null });
  const [pending, setPending] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => { if (q.data) { setList(q.data.signatories ?? []); setSigned(q.data.signed ?? {}); } }, [q.data]);

  async function persist(next: Signatory[], note: string) {
    setBusy(true); setMsg("");
    try { const r = await saveLib({ data: { eventId, signatories: next } }); if (!r.ok) return setMsg(r.message); setList(next); setMsg(note); void qc.invalidateQueries({ queryKey: ["template", eventId] }); }
    catch { setMsg("Could not save."); } finally { setBusy(false); }
  }
  async function pickImage(f: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setMsg("Use a PNG, JPG or WebP picture.");
    if (f.size > 3 * 1024 * 1024) return setMsg("Pictures must be under 3 MB.");
    setBusy(true); setMsg("");
    try { const r = await upload({ data: { eventId, kind: "signature", contentType: f.type as "image/png", base64: await toBase64(f) } }); if (!r.ok) return setMsg(r.message); setSigned((m) => ({ ...m, [r.ref]: r.url })); setDraft((d) => ({ ...d, imageUrl: r.ref })); }
    catch { setMsg("The signature could not be uploaded."); } finally { setBusy(false); }
  }

  return <section className="rounded-md border bg-card p-5">
    <h2 className="font-semibold">Signatures for certificates</h2>
    <p className="text-sm text-muted-foreground">Save each person once. In the certificate designer you just tick their names. Used for all events of this organization.</p>
    {q.isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p> : <div className="mt-4 space-y-2">
      {list.length === 0 && <p className="text-sm text-muted-foreground">No signatures saved yet.</p>}
      {list.map((g) => <div key={g.id} className="flex items-center gap-3 rounded-md border p-2 text-sm">
        {g.imageUrl && signed[g.imageUrl] ? <img src={signed[g.imageUrl]} alt="" className="h-10 w-20 object-contain" /> : <span className="w-20 text-xs text-muted-foreground">No signature</span>}
        <span className="min-w-0 flex-1 truncate"><b>{g.name}</b>{g.title ? ` · ${g.title}` : ""}</span>
        <Button type="button" size="sm" variant="ghost" disabled={busy} aria-label={`Remove ${g.name}`} onClick={() => { if (window.confirm(`Remove ${g.name}?`)) void persist(list.filter((x) => x.id !== g.id), "Removed."); }}><Trash2 /></Button>
      </div>)}
      <div className="grid gap-2 rounded-md border border-dashed p-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-center">
        <Input placeholder="Name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
        <Input placeholder="Designation, e.g. Director" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        <label className="flex cursor-pointer items-center gap-1 text-xs text-primary">{draft.imageUrl && signed[draft.imageUrl] ? <img src={signed[draft.imageUrl]} alt="" className="h-8 w-16 object-contain" /> : <Upload className="size-4" />}{draft.imageUrl ? "Change" : "Signature picture"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPending(f); }} /></label>
        <Button type="button" size="sm" disabled={busy || !draft.name.trim() || list.length >= 12} onClick={() => void persist([...list, { id: crypto.randomUUID(), name: draft.name.trim(), title: draft.title.trim(), imageUrl: draft.imageUrl }], `${draft.name.trim()} saved.`).then(() => setDraft({ name: "", title: "", imageUrl: null }))}>{busy ? <LoaderCircle className="animate-spin" /> : <Plus />}Add</Button>
      </div>
    </div>}
    {msg && <p role="status" className="mt-2 text-sm text-muted-foreground">{msg}</p>}
    <SignatureCleaner file={pending} onCancel={() => setPending(null)} onDone={(png) => { setPending(null); void pickImage(png); }} />
  </section>;
}
