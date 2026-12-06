import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, ExternalLink, FileUp, LoaderCircle, Mail, Mic, Paperclip, Pencil, Presentation, UserPlus, X, EyeOff, Eye, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Fold, usePaperIntake, useRegisterExtraSave } from "@/components/EventEditor";
import { addAbstractToRoster, getEventPapers, linkCoAuthor, requestPaperFile, savePaperSettings, updateAbstract } from "@/lib/abstract.functions";
import { readAbstractFile } from "@/lib/abstract-file";
import { fileAuthors } from "@/lib/abstract-import";
import { CoAuthorFields, type Co } from "@/components/CoAuthorFields";
import { countWords } from "@/lib/abstract-rules";
import { toast } from "sonner";
import { SouvenirStudio } from "@/components/SouvenirStudio";
import { AddPaper, ImportPapers } from "@/components/PaperIntake";
import { PaperInviteItems } from "@/components/PaperInvite";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Data = Awaited<ReturnType<typeof getEventPapers>>;
type Abs = Data["abstracts"][number];

const BADGE = { ready: { dot: "bg-primary", label: "Ready for souvenir" }, attention: { dot: "bg-accent", label: "Needs attention" }, action: { dot: "bg-destructive", label: "Action required" } } as const;
const STATUS: Record<string, string> = { submitted: "New", accepted_oral: "Accepted · Oral", accepted_poster: "Accepted · Poster", revision_needed: "Correction asked", rejected: "Not selected" };

export function PaperSettingsSection({ eventId }: { eventId: string }) {
  const key = ["event-papers", eventId];
  const q = useQuery({ queryKey: key, queryFn: () => getEventPapers({ data: { eventId } }) });
  const qc = useQueryClient();
  if (q.isLoading || !q.data) return null;
  return <SettingsCard key={JSON.stringify(q.data.settings)} eventId={eventId} s={q.data.settings} cost={q.data.autofillCredits} onSaved={() => { void qc.invalidateQueries({ queryKey: key }); }} />;
}

export function PapersPanel({ eventId, onOpenSettings }: { eventId: string; onOpenSettings?: () => void }) {
  const key = ["event-papers", eventId];
  const q = useQuery({ queryKey: key, queryFn: () => getEventPapers({ data: { eventId } }) });
  const qc = useQueryClient(); const refresh = () => { void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ["souvenir", eventId] }); };
  const [filter, setFilter] = useState("all"); const [search, setSearch] = useState(""); const [importOpen, setImportOpen] = useState(false);
  if (q.isLoading) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading papers…</p>;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">Papers could not be loaded.</p>;
  const d = q.data; const list = d.abstracts;
  const accepted = list.filter((a) => a.status.startsWith("accepted"));
  const shown = list.filter((a) => (filter === "all" || (filter === "awaited" ? !a.abstractText.trim() : filter === "new" ? a.status === "submitted" : filter === "accepted" ? a.status.startsWith("accepted") : filter === a.badge.badge))
    && (!search || `${a.title} ${a.authorName} ${a.submissionNo}`.toLowerCase().includes(search.toLowerCase())));
  const intake = { eventId, tracks: d.settings.tracks, wordLimit: d.settings.wordLimit, allowAi: d.settings.enabled && d.settings.allowAiUpload, cost: d.autofillCredits, onDone: () => { refresh(); void qc.invalidateQueries({ queryKey: ["paper-invite", eventId] }); } };
  const link = typeof window !== "undefined" ? `${window.location.origin}/events/${d.event.slug}/abstract` : "";

  return <div className="space-y-4">
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <AddPaper {...intake} />
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline">More<ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuItem onSelect={() => setImportOpen(true)}><FileUp />Import paper sheet</DropdownMenuItem>
            <DropdownMenuSeparator />
            <PaperInviteItems eventId={eventId} showClosed />
          </DropdownMenuContent></DropdownMenu>
        {onOpenSettings && <Button size="sm" variant="ghost" className="ml-auto" onClick={onOpenSettings}><Pencil />Rules</Button>}
      </div>
      <ImportPapers {...intake} open={importOpen} setOpen={setImportOpen} />
      {d.settings.enabled ? <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
          <code className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title="Link where authors send their papers">{link}</code>
          <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy />Copy link</Button>
        </div>
        : <p className="rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">Authors cannot send papers online for this event (turned off in Rules). You can still add papers yourself, and papers from your People sheet are listed here.</p>}
    </div>

    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Stat label="Received" value={list.length} /><Stat label="Accepted" value={accepted.length} />
      <Stat label="Waiting decision" value={list.filter((a) => a.status === "submitted").length} /><Stat label="Abstract awaited" value={list.filter((a) => !a.abstractText.trim()).length} />
    </div>
    <div className="flex flex-wrap gap-2">
      <Input className="h-9 max-w-xs" placeholder="Search title, author, number" value={search} onChange={(e) => setSearch(e.target.value)} />
      {[["all", "All"], ["awaited", "Awaited"], ["new", "New"], ["accepted", "Accepted"], ["ready", "Ready"], ["attention", "Attention"]].map(([k, l]) =>
        <button key={k} onClick={() => setFilter(k!)} className={`rounded-full border px-3 py-1 text-xs ${filter === k ? "bg-primary text-primary-foreground" : "bg-card"}`}>{l}</button>)}
    </div>

    {shown.length === 0 ? <p className="rounded-md border bg-card p-4 text-sm text-muted-foreground">{list.length ? "No abstracts match." : "No papers yet. Papers from your People sheet appear here by themselves; use Add for a file you received by email."}</p>
      : <ul className="space-y-3">{shown.map((a) => <AbstractCard key={a.id} a={a} eventId={eventId} isPaid={d.event.isPaid} wordLimit={d.settings.wordLimit} allowAi={intake.allowAi} callOpen={d.callOpen} onChange={refresh} />)}</ul>}

    <section className="space-y-3 border-t pt-5">
      <div><h3 className="font-display text-lg font-semibold">Souvenir book</h3>
        <p className="text-sm text-muted-foreground">Made from the accepted papers above. Add messages, check the preview, then lock and publish.</p></div>
      <SouvenirStudio eventId={eventId} />
    </section>
  </div>;
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-md border bg-card px-2.5 py-2"><p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-xl font-semibold tabular-nums">{value}</p></div>;
}

function SettingsCard({ eventId, s, cost, onSaved }: { eventId: string; s: Data["settings"]; cost: number; onSaved: () => void }) {
  const [enabled, setEnabled] = useState<boolean>(Boolean(s.enabled)); const [deadline, setDeadline] = useState(s.deadline?.slice(0, 10) ?? "");
  const [tracks, setTracks] = useState(s.tracks.join("\n")); const [limit, setLimit] = useState(s.wordLimit); const [ai, setAi] = useState(s.allowAiUpload);
  const intake = usePaperIntake();
  useEffect(() => {
    // A brochure/web page read fills only what is still empty here.
    if (!intake) return;
    if (intake.deadline) setDeadline((d) => d || intake.deadline);
    if (intake.tracks.length) setTracks((t) => (t.trim() ? t : intake.tracks.join("\n")));
    if (!s.enabled && intake.wordLimit) setLimit(intake.wordLimit);
    if (!s.enabled && (intake.deadline || deadline)) setEnabled(true);
  }, [intake]);
  const tracksArr = tracks.split("\n").map((t) => t.trim()).filter(Boolean);
  const dirty = enabled !== Boolean(s.enabled) || deadline !== (s.deadline?.slice(0, 10) ?? "") || limit !== s.wordLimit || ai !== s.allowAiUpload || tracksArr.join("\n") !== s.tracks.join("\n");
  useRegisterExtraSave(async () => {
    if (enabled && !deadline) return "Please choose the last date for abstracts (paper settings).";
    if (!dirty) return null;
    try { await savePaperSettings({ data: { eventId, enabled, deadline: deadline ? new Date(`${deadline}T23:59:59+05:30`).toISOString() : null, tracks: tracksArr, wordLimit: limit, allowAiUpload: ai } }); onSaved(); return null; }
    catch { return "Could not save paper settings."; }
  });
  return <Fold title="Abstract & paper submission (optional)" badge={enabled ? "On" : "Off"}>
    <p className="text-sm text-muted-foreground">Turn on only if authors should send abstracts for this event. Saved together with "Save event" below.</p>
    <div className="mt-4 space-y-3">
    <label className="flex items-center justify-between gap-3 rounded-md bg-muted/50 p-3 text-sm">Accept abstracts for this event<Switch checked={enabled} onCheckedChange={setEnabled} /></label>
    {enabled && <>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label>Last date *</Label><Input type="date" required value={deadline} onChange={(e) => setDeadline(e.target.value)} />{!deadline && <span className="mt-1 block text-xs text-destructive">Please choose the last date for abstracts.</span>}</div>
      <div><Label>Word limit</Label><Input type="number" min={100} max={1000} value={limit} onChange={(e) => setLimit(Number(e.target.value) || 300)} /></div>
    </div>
    <div><Label>Themes (one per line, optional)</Label><Textarea rows={4} value={tracks} onChange={(e) => setTracks(e.target.value)} placeholder={"Physics\nEnvironment\nInformation Technology"} /></div>
    <label className="flex items-center justify-between gap-3 text-sm"><span>Let authors upload Word/PDF to fill the form automatically<span className="block text-xs text-muted-foreground">Uses {cost} credits per file from your wallet. Free for authors.</span></span><Switch checked={ai} onCheckedChange={setAi} /></label>
    </>}
    {dirty && <p className="text-xs font-medium text-primary">Will be saved when you press "Save event" below.</p>}
    </div>
  </Fold>;
}

function AbstractCard({ a, eventId, isPaid, wordLimit, allowAi, callOpen, onChange }: { a: Abs; eventId: string; isPaid: boolean; wordLimit: number; allowAi: boolean; callOpen: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(false); const [edit, setEdit] = useState(false); const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Draft> | null>(null);
  const awaited = !a.abstractText.trim();
  const b = awaited ? { dot: "bg-accent", label: a.sourceLink ? "File link received" : "Abstract awaited" } : BADGE[a.badge.badge];
  // The author's Word/PDF is read here; the boxes open filled so the organizer checks and saves.
  async function attach(file: File) {
    setBusy("attach");
    try {
      const got = await readAbstractFile(file, eventId, allowAi, true);
      if (!got.ok) { toast.error(got.message); return; }
      const title = a.title.startsWith("Title awaited") ? got.fields.title : a.title;
      // The person this paper is listed under stays the main author; everyone else named in the file becomes a co-author.
      const fit = fileAuthors({ name: a.authorName, email: a.authorEmail }, got.fields.authors);
      setDraft({ title, abstractText: got.fields.abstract, keywords: got.fields.keywords.join(", "), authorAffiliation: a.authorAffiliation || fit.self?.affiliation || "", coAuthors: a.coAuthors.length ? a.coAuthors : fit.coAuthors,
        warn: fit.missing ? `This file does not name ${a.authorName}. Please check it is the right paper before saving.` : "",
        hint: fit.first ? `The file names ${fit.first} first. Change the main author if the book should print that name first.` : "" });
      setOpen(true); setEdit(true); toast.success("Read from the file. Please check and press Save.");
    } catch { toast.error("We could not read this file. Use Edit to type the abstract."); } finally { setBusy(null); }
  }
  async function ask() {
    setBusy("ask");
    try { const r = await requestPaperFile({ data: { eventId, id: a.id } }); toast[r.ok ? "success" : "error"](r.message); } catch { toast.error("The email could not be sent."); }
    setBusy(null);
  }
  async function act(label: string, fn: () => Promise<unknown>, ok: string) { setBusy(label); try { await fn(); toast.success(ok); onChange(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } setBusy(null); }
  const setStatus = (status: "accepted_oral" | "accepted_poster" | "revision_needed" | "rejected" | "submitted", ok: string) => act(status, () => updateAbstract({ data: { eventId, id: a.id, status, notify: status !== "submitted" } }), ok);
  return <li className="rounded-md border bg-card p-3">
    <div className="flex items-start gap-2">
      <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${b.dot}`} title={b.label} />
      <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)}>
        <p className="font-semibold leading-snug">{a.title}</p>
        <p className="text-xs text-muted-foreground">{a.submissionNo} · {a.authorName}{a.coAuthors.length ? ` +${a.coAuthors.length}` : ""}{a.authorAffiliation ? `, ${a.authorAffiliation}` : ""}{a.track ? ` · ${a.track}` : ""} · {a.presentationType === "poster" ? "Poster" : "Oral"}{a.intakeMode === "ai_file" ? " · from file" : ""}</p>
        <p className="mt-1 flex flex-wrap gap-1 text-[11px]"><span className="rounded bg-muted px-1.5">{STATUS[a.status] ?? a.status}</span><span className="rounded bg-muted px-1.5">{b.label}</span>
          {!a.inSouvenir && <span className="rounded bg-muted px-1.5">Not in souvenir</span>}
          {a.registrationId ? <span className="rounded bg-primary/10 px-1.5 text-primary">Registered · {a.registrationId}{isPaid && a.paymentStatus === "pending" ? " · fee pending" : ""}</span>
            : <span className="rounded bg-destructive/10 px-1.5 text-destructive">Not registered</span>}</p>
        {!awaited && a.badge.issues.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{a.badge.issues.join(" · ")}</p>}
      </button>
    </div>
    {open && (edit ? <EditForm a={a} draft={draft} eventId={eventId} wordLimit={wordLimit} onDone={() => { setEdit(false); setDraft(null); onChange(); }} /> : <div className="mt-3 space-y-3 border-t pt-3 text-sm">
      {awaited ? <p className="text-muted-foreground">{a.sourceLink ? "The author gave a link to the file. Open it, save it, then attach it here so its text goes into the souvenir." : "The abstract has not arrived yet. Attach the author's Word file, or ask the author to send it."}</p>
        : <p className="whitespace-pre-line leading-6">{a.abstractText}</p>}
      {a.keywords.length > 0 && <p className="text-xs"><b>Keywords:</b> {a.keywords.join(", ")}</p>}
      {a.coAuthors.length > 0 && <p className="text-xs"><b>Co-authors:</b> {a.coAuthors.map((c, i) => <span key={i}>{i > 0 && "; "}{c.name}{c.affiliation ? ` (${c.affiliation})` : ""}{c.sure && <span className="text-primary"> · Registered</span>}</span>)}</p>}
      {a.coAuthors.map((c, i) => c.registrationId && !c.sure && <p key={i} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{c.name} is also in People ({c.registrationId}).
        <Button size="sm" variant="outline" className="h-7" disabled={!!busy} onClick={() => void act("link", async () => { const r = await linkCoAuthor({ data: { eventId, id: a.id, index: i } }); if (!r.ok) throw new Error(r.message); }, "Linked — their certificate will mention this paper")}>Same person</Button></p>)}
      {a.figureUrl && <figure className="max-w-sm"><img src={a.figureUrl} alt={a.figureCaption ?? "Figure"} className="rounded border" /><figcaption className="mt-1 text-xs text-muted-foreground">{a.figureCaption || "No caption"}</figcaption></figure>}
      <p className="text-xs text-muted-foreground">{a.authorEmail} · {a.authorMobile}</p>
      {awaited ? <div className="flex flex-wrap gap-2">
        <Button size="sm" asChild disabled={!!busy}><label className="cursor-pointer">{busy === "attach" ? <LoaderCircle className="animate-spin" /> : <Paperclip />}Attach file
          <input type="file" accept=".docx,.pdf,application/pdf" className="hidden" disabled={!!busy} onChange={(e) => { const x = e.target.files?.[0]; if (x) void attach(x); e.target.value = ""; }} /></label></Button>
        {a.sourceLink && <Button size="sm" variant="outline" asChild><a href={a.sourceLink} target="_blank" rel="noopener noreferrer"><ExternalLink />Open file</a></Button>}
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline">More<ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            {callOpen && <DropdownMenuItem disabled={!!busy} onSelect={() => void ask()}><Mail />Ask author by email</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => setEdit(true)}><Pencil />Type it myself</DropdownMenuItem>
            <DropdownMenuItem disabled={!!busy} onSelect={() => void setStatus("rejected", "Marked not selected")}><X />Not selected</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>
        {a.participantId && <span className="inline-flex items-center gap-1 text-xs text-primary"><Check className="size-3" />Certificate will mention this paper</span>}
      </div> : <div className="flex flex-wrap gap-2">
        {a.sourceLink && <Button size="sm" variant="outline" asChild><a href={a.sourceLink} target="_blank" rel="noopener noreferrer"><ExternalLink />Open file</a></Button>}
        <Button size="sm" disabled={!!busy} onClick={() => setStatus("accepted_oral", "Accepted for oral — author emailed")}><Mic />Accept · Oral</Button>
        <Button size="sm" disabled={!!busy} onClick={() => setStatus("accepted_poster", "Accepted for poster — author emailed")}><Presentation />Accept · Poster</Button>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setStatus("revision_needed", "Author asked to correct")}><RotateCcw />Ask correction</Button>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setStatus("rejected", "Marked not selected")}><X />Not selected</Button>
        <Button size="sm" variant="ghost" onClick={() => setEdit(true)}><Pencil />Edit</Button>
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("souv", () => updateAbstract({ data: { eventId, id: a.id, inSouvenir: !a.inSouvenir, notify: false } }), a.inSouvenir ? "Removed from souvenir" : "Included in souvenir")}>{a.inSouvenir ? <EyeOff /> : <Eye />}{a.inSouvenir ? "Exclude from souvenir" : "Include in souvenir"}</Button>
        {a.status.startsWith("accepted") && !a.participantId && <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => act("roster", async () => { const r = await addAbstractToRoster({ data: { eventId, id: a.id } }); if (!r.ok) throw new Error(r.message); }, "Added to participants as presenter — paper title will appear on the certificate")}><UserPlus />Add to participants</Button>}
        {a.participantId && <span className="inline-flex items-center gap-1 text-xs text-primary"><Check className="size-3" />Certificate will mention this paper</span>}
      </div>}
    </div>)}
  </li>;
}

type Draft = { title: string; abstractText: string; authorAffiliation: string; keywords: string; coAuthors: Co[]; warn: string; hint: string };

function EditForm({ a, draft, eventId, wordLimit, onDone }: { a: Abs; draft?: Partial<Draft> | null; eventId: string; wordLimit: number; onDone: () => void }) {
  const [f, setF] = useState({ authorName: a.authorName, title: draft?.title || a.title, abstractText: draft?.abstractText || a.abstractText, authorAffiliation: draft?.authorAffiliation || (a.authorAffiliation ?? ""), figureCaption: a.figureCaption ?? "", keywords: draft?.keywords || a.keywords.join(", ") });
  const [co, setCo] = useState<Co[]>(() => (draft?.coAuthors ?? a.coAuthors).map((c) => ({ name: c.name, affiliation: c.affiliation ?? "", email: c.email ?? "" }))); const [busy, setBusy] = useState(false); const w = countWords(f.abstractText);
  return <div className="mt-3 space-y-2 border-t pt-3">
    {draft?.warn && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{draft.warn}</p>}
    {draft?.hint && <p className="text-xs text-muted-foreground">{draft.hint}</p>}
    <div><Label>Title</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
    <div className="grid gap-2 sm:grid-cols-2">
      <div><Label>Main author</Label><Input maxLength={120} value={f.authorName} onChange={(e) => setF({ ...f, authorName: e.target.value })} /></div>
      <div><Label>Author's institution</Label><Input value={f.authorAffiliation} onChange={(e) => setF({ ...f, authorAffiliation: e.target.value })} /></div>
    </div>
    <div><div className="flex justify-between"><Label>Abstract</Label><span className={`text-xs ${w > wordLimit ? "text-destructive" : "text-muted-foreground"}`}>{w} / {wordLimit}</span></div><Textarea rows={8} value={f.abstractText} onChange={(e) => setF({ ...f, abstractText: e.target.value })} /></div>
    <div><Label>Keywords</Label><Input value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} /></div>
    <CoAuthorFields value={co} onChange={setCo} />
    {a.hasFigure && <div><Label>Picture caption</Label><Input value={f.figureCaption} onChange={(e) => setF({ ...f, figureCaption: e.target.value })} /></div>}
    <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await updateAbstract({ data: { eventId, id: a.id, notify: false, edit: { ...f, keywords: f.keywords.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 8), coAuthors: co.map((c) => ({ name: c.name.trim(), affiliation: c.affiliation.trim(), email: c.email.trim().toLowerCase() })).filter((c) => c.name) } } }); toast.success("Saved"); onDone(); } catch { toast.error(f.abstractText.trim().length < 30 ? "Please add the abstract text before saving." : f.authorName.trim().length < 2 ? "Please enter the main author's name." : "Could not save"); } setBusy(false); }}>Save</Button><Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button></div>
  </div>;
}
