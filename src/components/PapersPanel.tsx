import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, MoreVertical, Trash2, Undo2, ExternalLink, FileUp, LoaderCircle, Mail, Mic, Paperclip, Pencil, Presentation, UserPlus, X, EyeOff, Eye, RotateCcw } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Fold, usePaperIntake, useRegisterExtraSave } from "@/components/EventEditor";
import { addAbstractToRoster, deleteAbstract, getEventPapers, linkCoAuthor, requestPaperFile, savePaperSettings, updateAbstract } from "@/lib/abstract.functions";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { readAbstractFile } from "@/lib/abstract-file";
import { fileAuthors } from "@/lib/abstract-import";
import { CoAuthorFields, type Co } from "@/components/CoAuthorFields";
import { countWords, paperStage, STAGE_LABEL, type Stage } from "@/lib/abstract-rules";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { includeEventInPlan } from "@/lib/plan.functions";
import { planIncludesConferencePro } from "@/lib/event-level";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { SouvenirStudio } from "@/components/SouvenirStudio";
import { AddPaper, ImportPapers } from "@/components/PaperIntake";
import { PaperInviteItems } from "@/components/PaperInvite";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Data = Awaited<ReturnType<typeof getEventPapers>>;
type Abs = Data["abstracts"][number];

// One colour per paper: green is reserved for papers with nothing left to do.
const TONE: Record<Stage, { dot: string; chip: string }> = {
  ready: { dot: "bg-primary", chip: "bg-primary/10 text-primary" }, review: { dot: "bg-info", chip: "bg-info/10 text-info" },
  awaited: { dot: "bg-accent", chip: "bg-accent/20 text-accent-foreground" }, attention: { dot: "bg-warning", chip: "bg-warning/15 text-warning" },
  excluded: { dot: "bg-muted-foreground/40", chip: "bg-muted text-muted-foreground" }, rejected: { dot: "bg-destructive", chip: "bg-destructive/10 text-destructive" },
};
const STAGES: Stage[] = ["ready", "review", "awaited", "attention", "excluded", "rejected"];
const stageOf = (a: Abs, isPaid: boolean) => paperStage({ status: a.status, inSouvenir: a.inSouvenir, abstractText: a.abstractText, badge: a.badge.badge, feePending: isPaid && a.paymentStatus === "pending" });

export function PaperSettingsSection({ eventId }: { eventId: string }) {
  const key = ["event-papers", eventId];
  const q = useQuery({ queryKey: key, queryFn: () => getEventPapers({ data: { eventId } }) });
  const qc = useQueryClient();
  if (q.isLoading || !q.data) return null;
  if (!q.data.papersAllowed) return <PapersLocked event={q.data.event} />;
  return <SettingsCard key={JSON.stringify(q.data.settings)} eventId={eventId} s={q.data.settings} cost={q.data.autofillCredits} onSaved={() => { void qc.invalidateQueries({ queryKey: key }); }} />;
}

/** A Standard event: papers and the souvenir book open after an upgrade to Conference Pro (free when the yearly plan already includes it). */
function PapersLocked({ event }: { event: Data["event"] }) {
  const qc = useQueryClient(); const include = useServerFn(includeEventInPlan);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const included = planIncludesConferencePro(event.tier);
  async function addFree() {
    setBusy(true);
    try { const r = await include({ data: { eventId: event.id } }); if (!r.ok) { toast.error(r.message); return; } toast.success("Papers and the souvenir book are now open for this event."); await qc.invalidateQueries(); }
    catch { toast.error("Could not upgrade this event. Please try again."); }
    finally { setBusy(false); }
  }
  return <Fold title="Papers & souvenir book" badge="Conference Pro">
    <div className="flex flex-wrap items-center gap-3">
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">This is a Standard event. Upgrade it to Conference Pro to call for papers, review them and publish a souvenir book. {included ? "Your plan already includes it." : "You pay only the difference; everything already here stays as it is."}</p>
      <Button type="button" size="sm" disabled={busy} onClick={() => included ? void addFree() : setOpen(true)}>{busy && <LoaderCircle className="animate-spin" />}{included ? "Turn on" : "Upgrade"}</Button>
    </div>
    {open && <UpgradeDialog event={{ id: event.id, title: event.title }} org={{ id: event.organizationId, name: event.organizationName, tier: event.tier }} onClose={() => setOpen(false)} />}
  </Fold>;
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
  const staged = list.map((a) => ({ a, stage: stageOf(a, d.event.isPaid).stage }));
  const shown = staged.filter(({ a, stage }) => (filter === "all" || filter === stage)
    && (!search || `${a.title} ${a.authorName} ${a.submissionNo}`.toLowerCase().includes(search.toLowerCase()))).map((x) => x.a);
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
          <code className={`min-w-0 flex-1 truncate text-xs text-muted-foreground ${d.event.published ? "" : "select-none opacity-50"}`} title="Link where authors send their papers">{link}</code>
          {!d.event.published && <span className="shrink-0 text-xs text-muted-foreground">Works after you publish</span>}
          <Button size="sm" variant="ghost" disabled={!d.event.published} onClick={() => { void navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy />Copy link</Button>
        </div>
        : <p className="rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">Authors cannot send papers online for this event (turned off in Rules). You can still add papers yourself, and papers from your People sheet are listed here.</p>}
    </div>

    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Stat label="Received" value={list.length} /><Stat label="Accepted" value={accepted.length} />
      <Stat label="Waiting decision" value={list.filter((a) => a.status === "submitted").length} /><Stat label="Abstract awaited" value={list.filter((a) => !a.abstractText.trim()).length} />
    </div>
    <div className="flex flex-wrap gap-2">
      <Input className="h-9 max-w-xs" placeholder="Search title, author, number" value={search} onChange={(e) => setSearch(e.target.value)} />
      <button onClick={() => setFilter("all")} className={`rounded-full border px-3 py-1 text-xs ${filter === "all" ? "bg-primary text-primary-foreground" : "bg-card"}`}>All</button>
      {STAGES.map((k) => { const n = staged.filter((x) => x.stage === k).length; return n === 0 && filter !== k ? null :
        <button key={k} onClick={() => setFilter(k)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${filter === k ? "border-foreground bg-muted font-semibold" : "bg-card"}`}><span className={`size-2 rounded-full ${TONE[k].dot}`} />{STAGE_LABEL[k]} {n}</button>; })}
    </div>

    {shown.length === 0 ? <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{list.length ? "No abstracts match." : "No papers yet. Papers from your People sheet appear here by themselves; use Add for a file you received by email."}</p>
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
    <label className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 p-3 text-sm">Accept abstracts for this event<Switch checked={enabled} onCheckedChange={setEnabled} /></label>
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
  const [draft, setDraft] = useState<Partial<Draft> | null>(null); const [confirm, setConfirm] = useState(false); const fileRef = useRef<HTMLInputElement>(null);
  const awaited = !a.abstractText.trim();
  const { stage, reason } = stageOf(a, isPaid); const tone = TONE[stage];
  const label = stage === "awaited" && a.sourceLink ? "File link received" : stage === "ready" || stage === "excluded" ? `${STAGE_LABEL[stage]} · ${a.presentationType === "poster" ? "Poster" : "Oral"}` : STAGE_LABEL[stage];
  const notes = stage === "attention" ? [reason, ...(awaited ? [] : a.badge.issues)].filter(Boolean) : [];
  // The author's Word/PDF is read here; the boxes open filled so the organizer checks and saves.
  const refreshCredits = useRefreshCredits();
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
    } catch { toast.error("We could not read this file. Use Edit to type the abstract."); } finally { setBusy(null); refreshCredits(); }
  }
  async function ask() {
    setBusy("ask");
    try { const r = await requestPaperFile({ data: { eventId, id: a.id } }); toast[r.ok ? "success" : "error"](r.message); } catch { toast.error("The email could not be sent."); }
    setBusy(null);
  }
  async function act(label: string, fn: () => Promise<unknown>, ok: string) { setBusy(label); try { await fn(); toast.success(ok); onChange(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } setBusy(null); }
  const setStatus = (status: "accepted_oral" | "accepted_poster" | "revision_needed" | "rejected" | "submitted", ok: string) => act(status, () => updateAbstract({ data: { eventId, id: a.id, status, notify: status !== "submitted" } }), ok);
  const startEdit = () => { setOpen(true); setEdit(true); };
  return <li className="rounded-2xl border bg-card p-3">
    <div className="flex items-start gap-2">
      <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${tone.dot}`} title={label} />
      <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)}>
        <p className="font-semibold leading-snug">{a.title}</p>
        <p className="text-xs text-muted-foreground">{a.submissionNo} · {a.authorName}{a.coAuthors.length ? ` +${a.coAuthors.length}` : ""}{a.registrationId ? ` · ${a.registrationId}` : " · Not registered"}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]"><span className={`rounded px-1.5 py-0.5 font-medium ${tone.chip}`}>{label}</span>
          {notes.length > 0 && <span className="text-muted-foreground">{notes.join(" · ")}</span>}</p>
      </button>
      <input ref={fileRef} type="file" accept=".docx,.pdf,application/pdf" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) void attach(x); e.target.value = ""; }} />
      <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="-mr-1 -mt-1 size-8 shrink-0" aria-label={`Actions for ${a.submissionNo}`} disabled={!!busy}>{busy ? <LoaderCircle className="animate-spin" /> : <MoreVertical />}</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {awaited ? <>
            <DropdownMenuItem onSelect={() => fileRef.current?.click()}><Paperclip />Attach file</DropdownMenuItem>
            {a.sourceLink && <DropdownMenuItem asChild><a href={a.sourceLink} target="_blank" rel="noopener noreferrer"><ExternalLink />Open file</a></DropdownMenuItem>}
            {callOpen && <DropdownMenuItem onSelect={() => void ask()}><Mail />Ask author by email</DropdownMenuItem>}
            <DropdownMenuItem onSelect={startEdit}><Pencil />Type it myself</DropdownMenuItem>
          </> : <>
            <DropdownMenuItem onSelect={() => void setStatus("accepted_oral", "Accepted for oral — author emailed")}><Mic />Accept · Oral</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void setStatus("accepted_poster", "Accepted for poster — author emailed")}><Presentation />Accept · Poster</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void setStatus("revision_needed", "Author asked to correct")}><RotateCcw />Ask correction</DropdownMenuItem>
          </>}
          {a.status === "rejected" ? <DropdownMenuItem onSelect={() => void setStatus("submitted", "Moved back for review")}><Undo2 />Review again</DropdownMenuItem>
            : <DropdownMenuItem onSelect={() => void setStatus("rejected", "Marked not selected")}><X />Not selected</DropdownMenuItem>}
          {!awaited && <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={startEdit}><Pencil />Edit</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void act("souv", () => updateAbstract({ data: { eventId, id: a.id, inSouvenir: !a.inSouvenir, notify: false } }), a.inSouvenir ? "Left out of souvenir" : "Included in souvenir")}>{a.inSouvenir ? <EyeOff /> : <Eye />}{a.inSouvenir ? "Leave out of souvenir" : "Include in souvenir"}</DropdownMenuItem>
            {a.status.startsWith("accepted") && !a.participantId && <DropdownMenuItem onSelect={() => void act("roster", async () => { const r = await addAbstractToRoster({ data: { eventId, id: a.id } }); if (!r.ok) throw new Error(r.message); }, "Added to participants as presenter — paper title will appear on the certificate")}><UserPlus />Add to participants</DropdownMenuItem>}
            {a.sourceLink && <DropdownMenuItem asChild><a href={a.sourceLink} target="_blank" rel="noopener noreferrer"><ExternalLink />Open file</a></DropdownMenuItem>}
          </>}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirm(true)}><Trash2 />Delete paper</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu>
    </div>
    <AlertDialog open={confirm} onOpenChange={setConfirm}><AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Delete this paper?</AlertDialogTitle>
        <AlertDialogDescription>“{a.title}” ({a.submissionNo}) will be removed from Papers and from the next souvenir. {a.authorName} stays in People. A book you have already published does not change until you compile it again. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel>
        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void act("delete", () => deleteAbstract({ data: { eventId, id: a.id } }), "Paper deleted")}>Delete</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
    {open && (edit ? <EditForm a={a} draft={draft} eventId={eventId} wordLimit={wordLimit} onDone={() => { setEdit(false); setDraft(null); onChange(); }} /> : <div className="mt-3 space-y-3 border-t pt-3 text-sm">
      {awaited ? <p className="text-muted-foreground">{a.sourceLink ? "The author gave a link to the file. Open it, save it, then attach it here so its text goes into the souvenir." : "The abstract has not arrived yet. Attach the author's Word file, or ask the author to send it."}</p>
        : <p className="whitespace-pre-line leading-6">{a.abstractText}</p>}
      {a.keywords.length > 0 && <p className="text-xs"><b>Keywords:</b> {a.keywords.join(", ")}</p>}
      {a.coAuthors.length > 0 && <p className="text-xs"><b>Co-authors:</b> {a.coAuthors.map((c, i) => <span key={i}>{i > 0 && "; "}{c.name}{c.affiliation ? ` (${c.affiliation})` : ""}{c.sure && <span className="text-primary"> · Registered</span>}</span>)}</p>}
      {a.coAuthors.map((c, i) => c.registrationId && !c.sure && <p key={i} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{c.name} is also in People ({c.registrationId}).
        <Button size="sm" variant="outline" className="h-7" disabled={!!busy} onClick={() => void act("link", async () => { const r = await linkCoAuthor({ data: { eventId, id: a.id, index: i } }); if (!r.ok) throw new Error(r.message); }, "Linked — their certificate will mention this paper")}>Same person</Button></p>)}
      {a.figureUrl && <figure className="max-w-sm"><img src={a.figureUrl} alt={a.figureCaption ?? "Figure"} className="rounded border" /><figcaption className="mt-1 text-xs text-muted-foreground">{a.figureCaption || "No caption"}</figcaption></figure>}
      <p className="text-xs text-muted-foreground">{[a.authorAffiliation, a.track, a.presentationType === "poster" ? "Poster" : "Oral", a.intakeMode === "ai_file" ? "from file" : ""].filter(Boolean).join(" · ")}</p>
      <p className="text-xs text-muted-foreground">{a.authorEmail} · {a.authorMobile}{isPaid && a.registrationId && a.paymentStatus === "pending" ? " · fee pending" : ""}</p>
      {awaited && a.status !== "rejected" && <Button size="sm" disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy === "attach" ? <LoaderCircle className="animate-spin" /> : <Paperclip />}Attach file</Button>}
      {a.participantId && <p className="inline-flex items-center gap-1 text-xs text-primary"><Check className="size-3" />Certificate will mention this paper</p>}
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
