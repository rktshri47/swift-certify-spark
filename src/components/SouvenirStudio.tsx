import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookOpen, Camera, ChevronDown, ExternalLink, Eye, FileUp, LoaderCircle, Lock, MoreVertical, Plus, Printer, Save, Sparkles, Trash2, Unlock, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { compileSouvenir, designSouvenirCover, draftMessage, getSouvenir, getSouvenirPreview, polishMessage, saveSouvenir, unlockSouvenir, uploadSouvenirImage, type SouvenirConfig } from "@/lib/souvenir.functions";
import { mergeCommittee } from "@/lib/committee";
import { nameKey } from "@/lib/abstract-import";
import { COVER_STYLES, coverKind, dateRange, hasBackCover, type CoverKind, type CoverStyle, type Dignitary } from "@/lib/souvenir-rules";
import { CoverPreview, MessageSignSheet, pagesToPdf, SouvenirBook, type SouvenirSnapshot } from "@/components/SouvenirBook";

type Msg = SouvenirConfig["messages"][number];
type Insert = SouvenirConfig["inserts"][number];
const PICTURES = "image/png,image/jpeg,image/webp,application/pdf";
const newId = () => crypto.randomUUID().slice(0, 8);
const toB64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });

/** Opens the device's file chooser from any button or menu item. */
function pickFile(onFile: (f: File) => void) {
  const input = document.createElement("input");
  input.type = "file"; input.accept = PICTURES; input.style.display = "none";
  input.onchange = () => { const f = input.files?.[0]; input.remove(); if (f) onFile(f); };
  document.body.appendChild(input); input.click();
}

export function SouvenirStudio({ eventId }: { eventId: string }) {
  const key = ["souvenir", eventId]; const qc = useQueryClient();
  const q = useQuery({ queryKey: key, queryFn: () => getSouvenir({ data: { eventId } }), refetchOnWindowFocus: false });
  const [cfg, setCfg] = useState<SouvenirConfig | null>(null); const [previews, setPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(""); const [confirm, setConfirm] = useState(false);
  const [openMsg, setOpenMsg] = useState<string | null>(null); const [signing, setSigning] = useState<Msg | null>(null);
  const [style, setStyle] = useState<CoverStyle>("classic"); const [hint, setHint] = useState("");
  const [preview, setPreview] = useState<{ snapshot: SouvenirSnapshot; urls: Record<string, string> } | null>(null);
  const signRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (q.data) { setCfg(q.data.config); setPreviews(q.data.previews); } }, [q.data]);
  if (q.isLoading || !cfg) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading souvenir…</p>;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">Souvenir could not be loaded.</p>;
  const d = q.data; const locked = d.locked;
  // Functional updates: an upload or AI reply that lands late must not undo what was typed meanwhile.
  const set = (p: Partial<SouvenirConfig>) => setCfg((c) => (c ? { ...c, ...p } : c));
  const setMsg = (id: string, p: Partial<Msg>) => setCfg((c) => (c ? { ...c, messages: c.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) } : c));
  const setInsert = (id: string, p: Partial<Insert>) => setCfg((c) => (c ? { ...c, inserts: c.inserts.map((x) => (x.id === id ? { ...x, ...p } : x)) } : c));
  const move = (i: number, dir: -1 | 1) => { const a = [...cfg.messages]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; set({ messages: a }); };
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  async function upload(file: File, onRef: (ref: string) => void) {
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf && !["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Use a picture (JPG, PNG) or a PDF."); return; }
    if (file.size > (isPdf ? 15_000_000 : 5_000_000)) { toast.error(isPdf ? "The PDF is too large (max 15 MB)." : "Picture is too large (max 5 MB)."); return; }
    setBusy("upload");
    try {
      const f = isPdf ? await (await import("@/lib/pdf-to-image")).pdfFirstPageToImage(file, 2480) : file;
      const r = await uploadSouvenirImage({ data: { eventId, base64: await toB64(f), contentType: f.type as "image/png" } });
      if (!r.ok) toast.error(r.message); else { setPreviews((p) => ({ ...p, [r.ref]: r.url })); onRef(r.ref); if (isPdf) toast.success("First page of the PDF added"); }
    } catch { toast.error(isPdf ? "This PDF could not be read. Save it as a picture and try again." : "Upload failed"); } finally { setBusy(""); }
  }
  async function save(silent = false, next: SouvenirConfig = cfg!) {
    setBusy("save"); try { const r = await saveSouvenir({ data: { eventId, config: next } }); if (!r.ok) { toast.error(r.message); return false; } if (!silent) toast.success("Saved"); await refresh(); return true; } catch { toast.error("Could not save"); return false; } finally { setBusy(""); }
  }
  async function openPreview() {
    if (!locked && !(await save(true))) return;
    setBusy("preview"); try { const r = await getSouvenirPreview({ data: { eventId } }); setPreview(r as any); } catch { toast.error("Preview could not open"); } finally { setBusy(""); }
  }
  async function designCover() {
    setBusy("design");
    try {
      const r = await designSouvenirCover({ data: { eventId, style, hint, expectedCost: d.coverCost } });
      if (!r.ok) { toast.error(r.message); return; }
      setPreviews((p) => ({ ...p, [r.ref]: r.url }));
      const next = { ...cfg!, coverArtRef: r.ref, coverMode: "art" as const }; setCfg(next);
      toast.success(r.cost ? `Cover designed · ${r.cost} credits used` : "Cover designed");
      await save(true, next);
    } catch { toast.error("The cover could not be designed. Please try again."); } finally { setBusy(""); }
  }
  async function writeMessage(m: Msg) {
    setBusy("ai" + m.id);
    try {
      const r = m.text.trim().length >= 40 ? await polishMessage({ data: { eventId, text: m.text, name: m.name, designation: m.designation } }) : await draftMessage({ data: { eventId, name: m.name, designation: m.designation, notes: m.text } });
      if (r.ok) { setMsg(m.id, { text: r.text }); toast.success("Ready — please read it once"); } else toast.error(r.message);
    } catch { toast.error("AI could not finish. Please try again."); } finally { setBusy(""); }
  }
  async function printToSign(m: Msg) {
    setBusy("sign" + m.id); setSigning(m);
    try {
      await new Promise((r) => setTimeout(r, 100));
      const root = signRef.current; if (!root) return;
      await Promise.all(Array.from(root.querySelectorAll("img")).map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
      await pagesToPdf(root, `${d.slug}-message-${nameKey(m.name).replace(/\s+/g, "-") || "draft"}.pdf`);
      toast.success("Print it, get it signed, then attach the signed copy here.");
    } catch { toast.error("The page could not be made. Please try again."); } finally { setSigning(null); setBusy(""); }
  }
  const addMessage = (p?: Dignitary) => {
    const m: Msg = { id: newId(), kind: "text", name: p?.name ?? "", designation: p?.designation ?? "", text: "", photoRef: p?.photoRef ?? null, imageRef: null };
    set({ messages: [...cfg.messages, m] }); setOpenMsg(m.id);
  };

  const p = d.plan; const ready = p.includedIds.length - p.notReadyCount;
  const kind = coverKind(cfg); const title = cfg.title || "Souvenir & Book of Abstracts";
  const have = new Set(cfg.messages.map((m) => nameKey(m.name)));
  const people = d.people.filter((x) => !have.has(nameKey(x.name)));
  const signed = cfg.messages.filter((m) => m.imageRef).length;
  const groups = cfg.committee.filter((c) => c.names.trim()).length;
  const pages = cfg.inserts.filter((x) => x.imageRef).length;
  const sum = {
    cover: kind === "own" ? "Own picture" : kind === "art" ? "AI design" : "Simple",
    messages: cfg.messages.length ? `${cfg.messages.length}${signed ? ` · ${signed} signed` : ""}` : "None yet",
    team: groups ? `${groups} ${groups === 1 ? "group" : "groups"}` : "None yet",
    extra: [pages ? `${pages} ${pages === 1 ? "page" : "pages"}` : "", hasBackCover(cfg) ? "Back cover" : ""].filter(Boolean).join(" · ") || "None",
  };

  return <div className="space-y-4">
    <div className="rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><BookOpen className="size-4 text-primary" />Souvenir book</h3>
        {d.published && <a href={`/events/${d.slug}/souvenir`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary">Open e-souvenir<ExternalLink className="size-3" /></a>}</div>
      <p className="mt-2 text-sm font-medium">Souvenir status: {ready} / {p.includedIds.length} abstracts ready{p.notReadyCount ? ` (${p.notReadyCount} need review)` : ""}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${p.includedIds.length ? (ready / p.includedIds.length) * 100 : 0}%` }} /></div>
      {locked ? <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><Lock className="size-4 text-primary" />Locked on {new Date(d.lockedAt!).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}. Readers see this version.
        <Button size="sm" variant="outline" disabled={!!busy} onClick={async () => { setBusy("unlock"); await unlockSouvenir({ data: { eventId } }); await refresh(); setBusy(""); toast.success("Unlocked — you can edit again. Only new abstracts will be charged next time."); }}><Unlock />Unlock to edit</Button></div>
      : <p className="mt-2 text-xs text-muted-foreground">{p.cost > 0 ? `${p.newIds.length} new abstracts × ${d.rate} credits = ${p.cost} credits (charged once). ` : "No new credits needed. "}Wallet: {d.balance} credits.</p>}
      {d.enabled && <label className="mt-3 flex items-center justify-between gap-3 text-sm"><span>Only authors whose fee is paid<span className="block text-xs text-muted-foreground">No fee = no place in souvenir</span></span><Switch disabled={locked} checked={cfg.onlyPaidAuthors} onCheckedChange={(v) => set({ onlyPaidAuthors: v })} /></label>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" disabled={!!busy || p.includedIds.length === 0} onClick={() => void openPreview()}>{busy === "preview" ? <LoaderCircle className="animate-spin" /> : <Eye />}Preview book</Button>
        {!locked && <Button disabled={!!busy || !p.canCompile} onClick={async () => { if (await save(true)) setConfirm(true); }}><Lock />Final Lock & Compile</Button>}
      </div>
      {!locked && !p.canCompile && <p className="mt-2 text-xs text-muted-foreground">{p.includedIds.length ? "Every included abstract must be green before you can compile." : "Accept some abstracts first."}</p>}
    </div>

    <Accordion type="single" collapsible className="rounded-md border bg-card px-4">
      <Section id="cover" title="Cover" summary={sum.cover} locked={locked}>
        <div className="flex gap-4">
          <div className="shrink-0"><CoverPreview config={cfg} event={d.event} urls={previews} width={120} /></div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-xs text-muted-foreground">Filled from your event: {[d.event.organizationName, d.event.title, dateRange(d.event.startDate, d.event.endDate), d.event.venue].filter(Boolean).join(" · ")}</p>
            <div className="flex flex-wrap gap-1.5">{([["designed", "Simple"], ["art", "AI design"], ["own", "Own picture"]] as [CoverKind, string][]).map(([id, label]) =>
              <Button key={id} size="sm" variant={(cfg.coverMode ?? kind) === id ? "default" : "outline"} onClick={() => set({ coverMode: id })}>{label}</Button>)}</div>
          </div>
        </div>
        {(cfg.coverMode ?? kind) === "art" && <div className="space-y-2 rounded-md border p-3">
          <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
            <Select value={style} onValueChange={(v) => setStyle(v as CoverStyle)}><SelectTrigger aria-label="Cover style"><SelectValue /></SelectTrigger><SelectContent>{COVER_STYLES.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent></Select>
            <Input value={hint} maxLength={200} placeholder="Your wish (optional), e.g. college building, blue tones" onChange={(e) => setHint(e.target.value)} />
          </div>
          <Button size="sm" disabled={!!busy} onClick={() => void designCover()}>{busy === "design" ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{busy === "design" ? "Designing… about a minute" : cfg.coverArtRef ? "Design again" : "Design cover"}</Button>
          <p className="text-xs text-muted-foreground">AI paints the picture; your title, logo and dates are printed over it exactly as typed. {d.coverCost > 0 ? `${d.coverCost} credits each time · Wallet: ${d.balance} credits.` : "Free."}</p>
        </div>}
        {(cfg.coverMode ?? kind) === "own" && <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => pickFile((f) => void upload(f, (ref) => set({ coverRef: ref, coverMode: "own" })))}><FileUp />{cfg.coverRef ? "Change cover" : "Upload cover"}</Button>
          <span className="text-xs text-muted-foreground">Picture or PDF of your finished cover.</span></div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Book title</Label><Input value={cfg.title} placeholder="Souvenir & Book of Abstracts" onChange={(e) => set({ title: e.target.value })} /></div>
          <div><Label>Extra line (optional)</Label><Input value={cfg.subtitle} onChange={(e) => set({ subtitle: e.target.value })} /></div>
          <div><Label>ISBN / ISSN (optional)</Label><Input value={cfg.isbn} onChange={(e) => set({ isbn: e.target.value })} /></div>
          <div><Label>Volume / issue (optional)</Label><Input value={cfg.volume} onChange={(e) => set({ volume: e.target.value })} /></div>
        </div>
      </Section>

      <Section id="messages" title="Messages" summary={sum.messages} locked={locked}>
        {cfg.messages.map((m, i) => { const open = openMsg === m.id; return <div key={m.id} className="rounded-md border">
          <button type="button" className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={open} onClick={() => setOpenMsg(open ? null : m.id)}>
            {m.photoRef && previews[m.photoRef] ? <img src={previews[m.photoRef]} alt="" className="size-9 shrink-0 rounded-full object-cover" /> : <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><UserRound className="size-4" /></span>}
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{m.name || "New message"}</span><span className="block truncate text-xs text-muted-foreground">{m.designation || `Page ${i + 2}`}</span></span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${m.imageRef ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{m.imageRef ? "Signed" : m.text.trim() ? "Draft" : "Empty"}</span>
            <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          {open && <div className="space-y-2 border-t p-3">
            <div className="grid gap-2 sm:grid-cols-2"><Input placeholder="Name (e.g. Prof. A. K. Sharma)" value={m.name} onChange={(e) => setMsg(m.id, { name: e.target.value })} /><Input placeholder="Designation (e.g. Vice-Chancellor)" value={m.designation} onChange={(e) => setMsg(m.id, { designation: e.target.value })} /></div>
            {m.imageRef && <div className="flex items-center gap-3 rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">{previews[m.imageRef] && <img src={previews[m.imageRef]} alt="" className="h-20 rounded border bg-background" />}The book prints this signed letter, not the text below.</div>}
            <Textarea rows={6} placeholder="Message text — or a few points for AI to write from" value={m.text} onChange={(e) => setMsg(m.id, { text: e.target.value })} />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => void writeMessage(m)}>{busy === "ai" + m.id ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{m.text.trim().length >= 40 ? "AI Polish" : "AI draft"}</Button>
              <Button size="sm" variant="outline" disabled={!!busy || m.text.trim().length < 10} onClick={() => void printToSign(m)}>{busy === "sign" + m.id ? <LoaderCircle className="animate-spin" /> : <Printer />}Print to sign</Button>
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => pickFile((f) => void upload(f, (ref) => setMsg(m.id, { imageRef: ref, kind: "text" })))}><FileUp />{m.imageRef ? "Change letter" : "Signed letter"}</Button>
              <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="More actions" className="ml-auto"><MoreVertical /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onSelect={() => pickFile((f) => void upload(f, (ref) => setMsg(m.id, { photoRef: ref })))}><Camera />{m.photoRef ? "Change photo" : "Add photo"}</DropdownMenuItem>
                  {m.photoRef && <DropdownMenuItem onSelect={() => setMsg(m.id, { photoRef: null })}>Remove photo</DropdownMenuItem>}
                  {m.imageRef && <DropdownMenuItem onSelect={() => setMsg(m.id, { imageRef: null, kind: "text" })}>Remove signed letter</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={i === 0} onSelect={() => move(i, -1)}><ArrowUp />Move up</DropdownMenuItem>
                  <DropdownMenuItem disabled={i === cfg.messages.length - 1} onSelect={() => move(i, 1)}><ArrowDown />Move down</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => set({ messages: cfg.messages.filter((x) => x.id !== m.id) })}><Trash2 />Remove message</DropdownMenuItem>
                </DropdownMenuContent></DropdownMenu>
            </div>
          </div>}
        </div>; })}
        {cfg.messages.length < 15 && (people.length === 0 ? <Button size="sm" variant="outline" onClick={() => addMessage()}><Plus />Add message</Button> :
          <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline"><Plus />Add message<ChevronDown /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-72 w-64 overflow-y-auto">
              {people.map((x) => <DropdownMenuItem key={x.name} onSelect={() => addMessage(x)}><span className="min-w-0"><span className="block truncate">{x.name}</span><span className="block truncate text-xs text-muted-foreground">{x.designation}</span></span></DropdownMenuItem>)}
              <DropdownMenuSeparator /><DropdownMenuItem onSelect={() => addMessage()}><Plus />Someone else</DropdownMenuItem>
            </DropdownMenuContent></DropdownMenu>)}
        <p className="text-xs text-muted-foreground">A letter already received as a PDF or picture can be attached straight away with "Signed letter".</p>
      </Section>

      <Section id="team" title="Organising team" summary={sum.team} locked={locked}>
        {cfg.committee.map((c, i) => <div key={i} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]"><Input placeholder="Group (e.g. Patrons)" value={c.group} onChange={(e) => set({ committee: cfg.committee.map((x, j) => (j === i ? { ...x, group: e.target.value } : x)) })} />
          <Textarea rows={2} placeholder="One name per line" value={c.names} onChange={(e) => set({ committee: cfg.committee.map((x, j) => (j === i ? { ...x, names: e.target.value } : x)) })} />
          <Button size="icon" variant="ghost" aria-label="Remove group" onClick={() => set({ committee: cfg.committee.filter((_, j) => j !== i) })}><Trash2 /></Button></div>)}
        <div className="flex flex-wrap gap-2">
          {cfg.committee.length < 15 && <Button size="sm" variant="outline" onClick={() => set({ committee: [...cfg.committee, { group: "", names: "" }] })}><Plus />Add group</Button>}
          {d.eventCommittee.length > 0 && <Button size="sm" variant="ghost" onClick={() => { set({ committee: mergeCommittee(cfg.committee, d.eventCommittee) }); toast.success("Team from event settings added. Save to keep it."); }}>Refill from event</Button>}
        </div>
      </Section>

      <Section id="extra" title="Extra pages" summary={sum.extra} locked={locked} last>
        {cfg.inserts.map((x) => <div key={x.id} className="flex items-center gap-2">
          {x.imageRef && previews[x.imageRef] ? <img src={previews[x.imageRef]} alt="" className="h-14 w-10 shrink-0 rounded border object-cover" /> : <span className="h-14 w-10 shrink-0 rounded border bg-muted" />}
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_170px]"><Input placeholder="Note for you (e.g. Sponsor advertisement)" value={x.label} onChange={(e) => setInsert(x.id, { label: e.target.value })} />
            <Select value={x.place} onValueChange={(v) => setInsert(x.id, { place: v as Insert["place"] })}><SelectTrigger aria-label="Where in the book"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="front">Before contents</SelectItem><SelectItem value="end">At the end</SelectItem></SelectContent></Select></div>
          <Button size="icon" variant="ghost" aria-label="Remove page" onClick={() => set({ inserts: cfg.inserts.filter((y) => y.id !== x.id) })}><Trash2 /></Button>
        </div>)}
        {cfg.inserts.length < 10 && <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" disabled={!!busy} onClick={() => pickFile((f) => void upload(f, (ref) => setCfg((c) => (c ? { ...c, inserts: [...c.inserts, { id: newId(), label: "", imageRef: ref, place: "end" }] } : c))))}><Plus />Add page</Button>
          <span className="text-xs text-muted-foreground">Full-page advertisement, notice or photo — picture or PDF.</span></div>}
        <div className="space-y-2 border-t pt-3"><Label>Back cover</Label>
          <div className="flex flex-wrap gap-1.5">{([["none", "None"], ["designed", "Designed"], ["own", "Own picture"]] as const).map(([id, label]) =>
            <Button key={id} size="sm" variant={cfg.backCover.mode === id ? "default" : "outline"} onClick={() => set({ backCover: { ...cfg.backCover, mode: id } })}>{label}</Button>)}</div>
          {cfg.backCover.mode === "designed" && <><Textarea rows={3} maxLength={1200} placeholder={"Address, website, phone — one per line"} value={cfg.backCover.text} onChange={(e) => set({ backCover: { ...cfg.backCover, text: e.target.value } })} />
            <p className="text-xs text-muted-foreground">Your logo{d.partnerCount ? ` and the ${d.partnerCount} ${d.partnerCount === 1 ? "partner" : "partners"} from event settings are` : " is"} added automatically.</p></>}
          {cfg.backCover.mode === "own" && <div className="flex flex-wrap items-center gap-3"><Button size="sm" variant="outline" disabled={!!busy} onClick={() => pickFile((f) => void upload(f, (ref) => setCfg((c) => (c ? { ...c, backCover: { ...c.backCover, mode: "own", imageRef: ref } } : c))))}><FileUp />{cfg.backCover.imageRef ? "Change picture" : "Upload picture"}</Button>
            {cfg.backCover.imageRef && previews[cfg.backCover.imageRef] && <img src={previews[cfg.backCover.imageRef]} alt="" className="h-14 w-10 rounded border object-cover" />}</div>}
        </div>
      </Section>
    </Accordion>
    {!locked && <Button disabled={!!busy} onClick={() => void save()}>{busy === "save" || busy === "upload" ? <LoaderCircle className="animate-spin" /> : <Save />}{busy === "upload" ? "Uploading…" : "Save souvenir"}</Button>}

    <div ref={signRef} aria-hidden style={{ position: "fixed", left: -10000, top: 0 }}>{signing && <MessageSignSheet m={signing} photo={signing.photoRef ? previews[signing.photoRef] : undefined} eventTitle={d.event.title} title={title} />}</div>

    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>Final Lock & Compile</DialogTitle>
      <DialogDescription>{p.cost > 0 ? `${p.newIds.length} abstracts × ${d.rate} credits = ${p.cost} credits will be taken from your wallet, only once.` : "No credits will be taken — every abstract was already paid for."} The book will be locked and published online for readers.</DialogDescription></DialogHeader>
      <div className="flex gap-2"><Button className="flex-1" disabled={!!busy} onClick={async () => { setBusy("compile"); try { const r = await compileSouvenir({ data: { eventId, expectedCost: p.cost } }); if (r.ok) { toast.success(`Souvenir ready with ${r.count} abstracts${r.charged ? ` · ${r.charged} credits used` : ""}`); setConfirm(false); await refresh(); } else toast.error(r.message); } catch { toast.error("Could not compile"); } setBusy(""); }}>{busy === "compile" && <LoaderCircle className="animate-spin" />}Confirm & compile</Button><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button></div>
    </DialogContent></Dialog>

    <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}><DialogContent className="flex h-[90dvh] max-w-[900px] flex-col gap-3 overflow-hidden bg-muted p-3 sm:p-6"><DialogHeader className="shrink-0 pr-8 text-left"><DialogTitle>Book preview</DialogTitle><DialogDescription>This is how the souvenir will look. Nothing is charged for preview.</DialogDescription></DialogHeader>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">{preview && <SouvenirBook snapshot={preview.snapshot} urls={preview.urls} fileName={`${d.slug}-souvenir-draft.pdf`} />}</div></DialogContent></Dialog>
  </div>;
}

/** One closed-by-default part of the form; its heading says what is inside so nothing has to be opened to check. */
function Section({ id, title, summary, locked, last, children }: { id: string; title: string; summary: string; locked: boolean; last?: boolean; children: React.ReactNode }) {
  return <AccordionItem value={id} className={last ? "border-b-0" : ""}>
    <AccordionTrigger className="hover:no-underline"><span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-2"><span className="font-semibold">{title}</span><span className="truncate text-xs font-normal text-muted-foreground">{summary}</span></span></AccordionTrigger>
    <AccordionContent><fieldset disabled={locked} className="min-w-0 space-y-3 disabled:opacity-60">{children}</fieldset></AccordionContent>
  </AccordionItem>;
}
