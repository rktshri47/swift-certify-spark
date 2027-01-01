import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, LoaderCircle, Plus, Trash2 } from "@/components/icons";
import { RowsSkeleton } from "@/components/PageEnter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SignatureCleaner } from "@/components/SignatureCleaner";
import { Fold, useRegisterExtraSave } from "@/components/EventEditor";
import { getEventTemplate, saveOrgSignatories, uploadTemplateImage, type Signatory } from "@/lib/template.functions";

function toBase64(file: File) {
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(file); });
}

/** Organization-wide people who sign certificates. Edited inline like co-hosts; saved with "Save event". */
export function SignatoryVault({ eventId }: { eventId: string }) {
  const fetchTpl = useServerFn(getEventTemplate); const saveLib = useServerFn(saveOrgSignatories); const upload = useServerFn(uploadTemplateImage); const qc = useQueryClient();
  const q = useQuery({ queryKey: ["signatories", eventId], queryFn: () => fetchTpl({ data: { eventId } }) });
  const [list, setList] = useState<Signatory[]>([]); const [saved, setSaved] = useState(""); const [signed, setSigned] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<{ i: number; file: File } | null>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<number | null>(null); const [msg, setMsg] = useState("");
  useEffect(() => { if (q.data) { const l = q.data.signatories ?? []; setList(l); setSaved(JSON.stringify(l)); setSigned(q.data.signed ?? {}); } }, [q.data]);
  const update = (i: number, p: Partial<Signatory>) => setList((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));

  /** A picture or designation without a name would be dropped on save, so the organizer is asked for the name instead. */
  const nameMissing = (g: Signatory) => !g.name.trim() && Boolean(g.imageUrl || g.title.trim());

  useRegisterExtraSave(async () => {
    const gap = list.findIndex(nameMissing);
    if (gap >= 0) {
      const row = rowsRef.current?.children[gap];
      row?.closest("details")?.setAttribute("open", ""); row?.scrollIntoView({ block: "center" });
      return "Certificate signatories: type the name for each signature, or remove that row.";
    }
    const clean = list.filter((g) => g.name.trim()).map((g) => ({ ...g, name: g.name.trim(), title: g.title.trim() }));
    if (JSON.stringify(clean) === saved) return null;
    try { const r = await saveLib({ data: { eventId, signatories: clean } }); if (!r.ok) return r.message; setSaved(JSON.stringify(clean)); void qc.invalidateQueries({ queryKey: ["template", eventId] }); return null; }
    catch { return "Could not save signatures."; }
  });

  async function pickImage(i: number, f: File) {
    if (f.size > 3 * 1024 * 1024) return setMsg("Pictures must be under 3 MB.");
    setBusy(i); setMsg("");
    try { const r = await upload({ data: { eventId, kind: "signature", contentType: f.type as "image/png", base64: await toBase64(f) } }); if (!r.ok) return setMsg(r.message); setSigned((m) => ({ ...m, [r.ref]: r.url })); update(i, { imageUrl: r.ref }); }
    catch { setMsg("The signature could not be uploaded."); } finally { setBusy(null); }
  }

  const n = list.filter((g) => g.name.trim()).length;
  return <Fold title="Certificate signatories" badge={n ? `${n} saved` : "None"}>
    <div className="flex items-center"><p className="mr-auto text-xs text-muted-foreground">Saved once for all events of this organization. In the certificate designer you just tick names.</p>
      <Button type="button" variant="outline" size="sm" disabled={list.length >= 12} onClick={() => setList((l) => [...l, { id: crypto.randomUUID(), name: "", title: "", imageUrl: null }])}><Plus />Add</Button></div>
    {q.isLoading ? <RowsSkeleton rows={2} className="mt-3"/> : <div className="mt-3 space-y-2">
      {list.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
      <div ref={rowsRef} className="space-y-2">{list.map((g, i) => <div key={g.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <label className="grid h-14 w-24 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed bg-background" title="Upload signature">
          {busy === i ? <LoaderCircle className="size-4 animate-spin" /> : g.imageUrl && signed[g.imageUrl] ? <img src={signed[g.imageUrl]} alt={`${g.name} signature`} className="size-full object-contain" /> : <ImagePlus className="size-5 text-muted-foreground" />}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPending({ i, file: f }); }} /></label>
        <Input placeholder="Name" value={g.name} className="min-w-40 flex-1" onChange={(e) => update(i, { name: e.target.value })} />
        <Input placeholder="Designation, e.g. Director" value={g.title} className="min-w-40 flex-1" onChange={(e) => update(i, { title: e.target.value })} />
        <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => setList((l) => l.filter((_, j) => j !== i))}><Trash2 /></Button>
        {nameMissing(g) && <p role="alert" className="w-full text-xs text-destructive">Type the name. Without it this signature cannot be saved.</p>}
      </div>)}</div>
    </div>}
    {msg && <p role="status" className="mt-2 text-sm text-destructive">{msg}</p>}
    <SignatureCleaner file={pending?.file ?? null} onCancel={() => setPending(null)} onDone={(png) => { const i = pending?.i ?? 0; setPending(null); void pickImage(i, png); }} />
  </Fold>;
}
