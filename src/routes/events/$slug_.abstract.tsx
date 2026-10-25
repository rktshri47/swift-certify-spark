import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, FileText, FileUp, LoaderCircle, Lock, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PublicHeader } from "@/components/PublicHeader";
import { extractAbstractFromFile, getAbstractStatus, getMyAuthorContact, getMyEventAbstracts, getPaperCall, submitAbstract, updateMyAbstract } from "@/lib/abstract.functions";
import { normalizeText } from "@/lib/legacy-hindi";
import { isConfident, parseAbstractText } from "@/lib/abstract-parse";
import { countWords } from "@/lib/abstract-rules";
import { useSessionEmail } from "@/hooks/use-session";

export const Route = createFileRoute("/events/$slug_/abstract")({
  loader: ({ params }) => getPaperCall({ data: { slug: params.slug } }),
  head: ({ loaderData }) => {
    const t = loaderData ? `Submit abstract · ${loaderData.event.title}` : "Submit abstract | CerGeMA";
    const d = loaderData ? `Send your paper or poster abstract for ${loaderData.event.title} by ${loaderData.event.organizationName}.` : "Send your paper abstract.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] };
  },
  component: AbstractPage,
});

type Co = { name: string; affiliation: string; email: string };
const STATUS: Record<string, string> = { submitted: "Under review", accepted_oral: "Accepted — oral presentation", accepted_poster: "Accepted — poster", revision_needed: "Small correction needed — please contact the organizer", rejected: "Not selected this time" };

function fileToBase64(f: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });
}

type Mine = Awaited<ReturnType<typeof getMyEventAbstracts>>;

function AbstractPage() {
  const call = Route.useLoaderData();
  const email = useSessionEmail();
  const [mine, setMine] = useState<Mine | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [showLookup, setShowLookup] = useState(false);
  const eventId = call?.event.id;
  useEffect(() => {
    if (!email || !eventId) { setMine(null); return; }
    getMyEventAbstracts({ data: { eventId } }).then(setMine).catch(() => setMine([]));
  }, [email, eventId]);
  if (!call) return <Shell><p className="text-sm">This event was not found.</p></Shell>;
  const { event, settings, open } = call;
  const has = !!mine && mine.length > 0;
  const reload = () => { if (email) getMyEventAbstracts({ data: { eventId: event.id } }).then((r) => { setMine(r); setEditing(null); }).catch(() => {}); };
  return <Shell>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {email ? <Link to="/dashboard" className="inline-flex items-center gap-1 font-medium text-primary"><ArrowLeft className="size-4" />Back to my dashboard</Link>
        : <Link to="/events/$slug" params={{ slug: event.slug }} className="inline-flex items-center gap-1 text-muted-foreground"><ArrowLeft className="size-4" />Back to event</Link>}
      {email && <Link to="/events/$slug" params={{ slug: event.slug }} className="text-muted-foreground underline-offset-2 hover:underline">View event page</Link>}
    </div>
    <p className="mt-4 text-sm font-semibold text-primary">{event.organizationName}</p>
    <h1 className="font-display text-2xl font-semibold sm:text-3xl">{event.title}</h1>
    <p className="mt-1 text-sm text-muted-foreground">Abstract submission{settings.deadline ? ` · last date ${new Date(settings.deadline).toLocaleDateString("en-IN", { dateStyle: "medium" })}` : ""}</p>
    <div className="mt-6 space-y-4">
      {has && mine!.map((a) => editing === a.submissionNo
        ? <SubmitForm key={a.submissionNo} existing={a} eventId={event.id} tracks={settings.tracks} wordLimit={settings.wordLimit} allowAi={settings.allowAiUpload} loggedIn
            onCancel={() => setEditing(null)} onDone={reload} />
        : <StatusCard key={a.submissionNo} a={a} onEdit={() => setEditing(a.submissionNo)} />)}
      {has && <p className="text-xs text-muted-foreground">Only one abstract is allowed per person. You can edit it until the last date, while it is under review.</p>}
      {!has && (open
        ? <SubmitForm eventId={event.id} tracks={settings.tracks} wordLimit={settings.wordLimit} allowAi={settings.allowAiUpload} loggedIn={!!email} defaultEmail={email ?? ""} onDone={reload} />
        : <p className="rounded-md border bg-card p-4 text-sm">Abstract submission is closed for this event.</p>)}
      {!email && <div className="pt-2 text-sm">
        <button type="button" className="text-muted-foreground underline underline-offset-2" onClick={() => setShowLookup((v) => !v)}>Already sent one? Check its status</button>
        {showLookup && <div className="mt-3"><StatusCheck /></div>}
      </div>}
    </div>
  </Shell>;
}

function StatusCard({ a, onEdit }: { a: Mine[number]; onEdit: () => void }) {
  const ok = a.status.startsWith("accepted"); const bad = a.status === "rejected"; const fix = a.status === "revision_needed";
  const tone = ok ? "border-primary/50 bg-primary/5" : fix ? "border-accent bg-accent/30" : bad ? "bg-muted" : "bg-card";
  return <div className={`rounded-lg border-2 p-4 ${tone}`}>
    <div className="flex items-start gap-3">
      {ok ? <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-primary" /> : <Clock className="mt-0.5 size-6 shrink-0 text-muted-foreground" />}
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your abstract · {a.submissionNo}</p>
        <p className="mt-0.5 font-semibold break-words">{a.title}</p>
        <p className="mt-1 text-sm">Status: <b>{STATUS[a.status] ?? a.status}</b></p>
        <p className="mt-0.5 text-xs text-muted-foreground">Sent on {new Date(a.submittedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}{a.updatedAt !== a.submittedAt ? ` · last changed ${new Date(a.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}` : ""}</p>
        {a.canEdit ? <Button size="sm" variant="outline" className="mt-3" onClick={onEdit}><Pencil />Edit my abstract</Button>
          : <p className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3.5" />Locked — the last date has passed or a decision is made.</p>}
      </div>
    </div>
  </div>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen"><PublicHeader /><main className="mx-auto max-w-3xl px-4 py-8">{children}</main></div>;
}

function StatusCheck() {
  const [no, setNo] = useState(""); const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<Awaited<ReturnType<typeof getAbstractStatus>> | "none" | null>(null);
  return <form className="space-y-3 rounded-md border bg-card p-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { setRes((await getAbstractStatus({ data: { submissionNo: no, email } })) ?? "none"); } catch { setRes("none"); } setBusy(false); }}>
    <div><Label>Submission number</Label><Input value={no} onChange={(e) => setNo(e.target.value)} placeholder="ABS-2026-001XX" required /></div>
    <div><Label>Email used</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
    <Button disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : <Search />}Check</Button>
    {res === "none" && <p className="text-sm text-destructive">No abstract found with these details.</p>}
    {res && res !== "none" && <div className="rounded-md bg-muted p-3 text-sm"><p className="font-semibold">{res.title}</p><p className="mt-1">Status: <b>{STATUS[res.status] ?? res.status}</b></p></div>}
  </form>;
}

function SubmitForm({ eventId, tracks, wordLimit, allowAi, loggedIn, defaultEmail, onDone, existing, onCancel }: { eventId: string; tracks: string[]; wordLimit: number; allowAi: boolean; loggedIn: boolean; defaultEmail?: string; onDone?: () => void; existing?: Mine[number]; onCancel?: () => void }) {
  const ex = existing?.fields;
  const [choice, setChoice] = useState<"manual" | "ai" | null>(existing ? "manual" : null);
  const [f, setF] = useState(ex ? { title: ex.title, track: ex.track || (tracks[0] ?? ""), presentationType: existing!.presentationType, abstractText: ex.abstractText, keywords: ex.keywords.join(", "), authorName: ex.authorName, authorEmail: ex.authorEmail, authorMobile: ex.authorMobile, authorAffiliation: ex.authorAffiliation, figureCaption: ex.figureCaption }
    : { title: "", track: tracks[0] ?? "", presentationType: "oral" as "oral" | "poster", abstractText: "", keywords: "", authorName: "", authorEmail: defaultEmail ?? "", authorMobile: "", authorAffiliation: "", figureCaption: "" });
  const [co, setCo] = useState<Co[]>(ex?.coAuthors ?? []);
  // Registered users: fill name, mobile and institution from their registration.
  useEffect(() => {
    if (!loggedIn || existing) return;
    getMyAuthorContact({ data: { eventId } }).then((c) => {
      if (c) setF((p) => ({ ...p, authorName: p.authorName || c.name, authorMobile: p.authorMobile || c.mobile, authorAffiliation: p.authorAffiliation || c.organization }));
    }).catch(() => {});
  }, [loggedIn, existing, eventId]);
  const [fontNote, setFontNote] = useState(false);
  // Old Hindi fonts (Kruti Dev etc.) pasted or typed: fixed for free when the box loses focus.
  const fixFont = (k: keyof typeof f) => () => { const n = normalizeText(String(f[k])); if (n.converted) { setF((p) => ({ ...p, [k]: n.text })); setFontNote(true); } };
  const [fig, setFig] = useState<File | null>(null);
  const [aiBusy, setAiBusy] = useState(false); const [aiMsg, setAiMsg] = useState(""); const [usedAi, setUsedAi] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const words = countWords(f.abstractText); const over = words > wordLimit;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function autoFill(file: File) {
    setAiBusy(true); setAiMsg("");
    try {
      if (file.size > 6_000_000) { setAiMsg("This file is too large (max 6 MB)."); return; }
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      let payload: { eventId: string; pdfBase64?: string; text?: string } = { eventId };
      let fields: ReturnType<typeof parseAbstractText> | null = null; let note = "Filled from your file. Please check everything below before sending.";
      if (isPdf) {
        if (!allowAi) { setAiMsg("Please upload a Word (.docx) file for this event, or type your details."); return; }
        payload.pdfBase64 = await fileToBase64(file);
      } else {
        // Font-aware reader: only old-Hindi-font text is changed; English, numbers and equations stay exactly as typed.
        const buf = await file.arrayBuffer();
        const n = (await import("@/lib/docx-text").then((m) => m.readDocx(buf))) ?? normalizeText((await (await import("mammoth")).extractRawText({ arrayBuffer: buf })).value);
        if (n.converted) note = "Your old Hindi font was changed to standard Hindi. " + note;
        const local = parseAbstractText(n.text);
        // AI first (keeps the original language, never translates); free reader only as backup.
        if (!allowAi) fields = local; else { payload.text = n.text; (payload as any)._local = local; }
      }
      if (!fields) {
        const local = (payload as any)._local as ReturnType<typeof parseAbstractText> | undefined;
        delete (payload as any)._local;
        const r = await extractAbstractFromFile({ data: payload }).catch(() => ({ ok: false as const, message: "AI is busy right now." }));
        if (r.ok) fields = r.fields;
        else if (local && isConfident(local)) fields = local;
        else { setAiMsg(r.message); return; }
      }
      const r = { fields };
      const [main, ...rest] = r.fields.authors;
      setF((p) => ({ ...p, title: r.fields.title || p.title, abstractText: r.fields.abstract || p.abstractText, keywords: r.fields.keywords.join(", ") || p.keywords,
        authorName: p.authorName || main?.name || "", authorAffiliation: p.authorAffiliation || main?.affiliation || "", authorEmail: p.authorEmail || main?.email || "", figureCaption: r.fields.figureCaption || p.figureCaption }));
      if (rest.length) setCo(rest.slice(0, 10));
      setUsedAi(true); setAiMsg(note);
    } catch { setAiMsg("We could not read this file. Please type your details below."); }
    finally { setAiBusy(false); }
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault(); setErr(""); if (over) return;
    if (fig && !f.figureCaption.trim()) { setErr("Please write a caption for the picture."); return; }
    if (!preview) { setPreview(true); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    setBusy(true);
    try {
      if (existing) {
        const u = await updateMyAbstract({ data: { eventId, submissionNo: existing.submissionNo, title: f.title, track: f.track, presentationType: f.presentationType, abstractText: f.abstractText, keywords: f.keywords.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 8), authorAffiliation: f.authorAffiliation, coAuthors: co.filter((c) => c.name.trim()), figureCaption: f.figureCaption } });
        if (u.ok) onDone?.(); else setErr(u.message);
        return;
      }
      const figureBase64 = fig ? await fileToBase64(fig) : undefined;
      const r = await submitAbstract({ data: { eventId, ...f, authorEmail: loggedIn && defaultEmail ? defaultEmail : f.authorEmail, keywords: f.keywords.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 8), coAuthors: co.filter((c) => c.name.trim()),
        figureBase64, figureType: fig ? (fig.type as "image/png") : undefined, intakeMode: usedAi ? "ai_file" : "text" } });
      if (r.ok) setDone(r.submissionNo); else setErr(r.message);
    } catch (x) { setErr(x instanceof Error && x.message.length < 200 ? x.message : "Please check the form and try again."); }
    finally { setBusy(false); }
  }

  if (preview && !done) {
    const kw = f.keywords.split(",").map((k) => k.trim()).filter(Boolean);
    const authors = [{ name: f.authorName, affiliation: f.authorAffiliation }, ...co.filter((c) => c.name.trim())];
    return <div className="space-y-4">
      <div className="rounded-md bg-primary/10 p-3 text-sm text-primary">This is how your abstract will look to reviewers and in the souvenir. Please check every word, symbol and equation.</div>
      <article className="rounded-md border bg-card p-5">
        <h2 className="font-display text-xl font-semibold leading-snug">{f.title}</h2>
        <p className="mt-2 text-sm">{authors.map((a, i) => <span key={i}>{i > 0 && "; "}<b>{a.name}</b>{a.affiliation && `, ${a.affiliation}`}</span>)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{f.track && `${f.track} · `}{f.presentationType === "poster" ? "Poster" : "Oral"} · {words} words</p>
        <p className="mt-4 whitespace-pre-line text-justify leading-7">{f.abstractText}</p>
        {kw.length > 0 && <p className="mt-3 text-sm"><b>Keywords:</b> {kw.join(", ")}</p>}
        {fig && <p className="mt-3 text-sm text-muted-foreground">Picture: {fig.name}{f.figureCaption && ` — ${f.figureCaption}`}</p>}
      </article>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" variant="outline" size="lg" onClick={() => setPreview(false)} disabled={busy}><Pencil />Go back and correct</Button>
        <Button type="button" size="lg" onClick={() => void submit()} disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : <CheckCircle2 />}{existing ? "Looks right — save" : "Looks right — send"}</Button>
      </div>
    </div>;
  }
  if (done) return  <div className="rounded-md border bg-card p-6 text-center"><CheckCircle2 className="mx-auto size-10 text-primary" /><h2 className="mt-3 font-display text-2xl font-semibold">Abstract received</h2><p className="mt-2 text-sm text-muted-foreground">Your submission number</p><p className="mt-1 font-mono text-2xl font-bold">{done}</p><p className="mt-3 text-sm text-muted-foreground">{loggedIn ? "You can see its status any time on this page or your dashboard." : "We have emailed this to you. Use it with your email to check your status."}</p><div className="mt-4 flex flex-wrap justify-center gap-2">{loggedIn && <Button asChild><Link to="/dashboard"><ArrowLeft />Go to my dashboard</Link></Button>}</div></div>;

  if (!choice) return <div>
    <p className="text-base font-semibold">How would you like to send your abstract?</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <button type="button" onClick={() => setChoice("manual")} className="flex min-h-28 items-start gap-3 rounded-lg border-2 bg-card p-4 text-left transition hover:border-primary">
        <FileText className="mt-0.5 size-7 shrink-0 text-primary" />
        <span><span className="block font-semibold">Type or copy-paste</span><span className="mt-1 block text-sm text-muted-foreground">Fill a short form yourself.</span></span>
      </button>
      {<button type="button" onClick={() => setChoice("ai")} className="flex min-h-28 items-start gap-3 rounded-lg border-2 border-primary/40 bg-primary/5 p-4 text-left transition hover:border-primary">
        <Sparkles className="mt-0.5 size-7 shrink-0 text-primary" />
        <span><span className="flex flex-wrap items-center gap-2 font-semibold">Upload {allowAi ? "Word / PDF" : "Word file"}<span className="rounded-full bg-primary px-2 py-0.5 text-[11px] text-primary-foreground">Smart fill</span></span><span className="mt-1 block text-sm text-muted-foreground">File ready? The form fills itself — any language, even old Hindi fonts like Kruti Dev. You just check and send.</span></span>
      </button>}
    </div>
  </div>;

  if (choice === "ai" && !usedAi) return <div className="space-y-4">
    <button type="button" onClick={() => setChoice(null)} className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Change option</button>
    <label className={`flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary/50 bg-primary/5 p-6 text-center ${aiBusy ? "pointer-events-none opacity-80" : ""}`}>
      {aiBusy ? <LoaderCircle className="size-9 animate-spin text-primary" /> : <FileUp className="size-9 text-primary" />}
      <span className="font-semibold">{aiBusy ? "Reading your file…" : allowAi ? "Tap to choose your Word or PDF file" : "Tap to choose your Word (.docx) file"}</span>
      <span className="text-sm text-muted-foreground">{aiBusy ? "This takes a few seconds." : "Title, authors, abstract and keywords will be filled for you."}</span>
      <input type="file" accept={allowAi ? ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" : ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"} className="hidden" disabled={aiBusy} onChange={(e) => { const x = e.target.files?.[0]; if (x) void autoFill(x); e.target.value = ""; }} />
    </label>
    {aiMsg && <p className="text-sm">{aiMsg} <button type="button" className="font-medium text-primary underline" onClick={() => setChoice("manual")}>Type it instead</button></p>}
  </div>;

  return <form onSubmit={submit} className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {existing ? <p className="font-semibold">Edit abstract · {existing.submissionNo}</p>
        : <button type="button" onClick={() => { setChoice(null); setUsedAi(false); setAiMsg(""); }} className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Change option</button>}
      {usedAi && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary"><Sparkles className="size-3.5" />Filled from your file — please check and correct</span>}
    </div>
    {usedAi && aiMsg && <p className="text-sm text-muted-foreground">{aiMsg}</p>}
    {fontNote && <p className="rounded-md bg-primary/10 p-2 text-sm text-primary">Old Hindi font text was changed to standard Hindi. Please check it once.</p>}

    <fieldset className="space-y-3 rounded-md border bg-card p-4"><legend className="px-1 text-sm font-semibold">Your details</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Full name</Label><Input value={f.authorName} onChange={set("authorName")} onBlur={fixFont("authorName")} required disabled={!!existing} /></div>
        <div><Label>Institution</Label><Input value={f.authorAffiliation} onChange={set("authorAffiliation")} onBlur={fixFont("authorAffiliation")} /></div>
        <div><Label>Email</Label><Input type="email" value={loggedIn && defaultEmail && !existing ? defaultEmail : f.authorEmail} onChange={set("authorEmail")} required disabled={!!existing || (loggedIn && !!defaultEmail)} /></div>
        <div><Label>Mobile</Label><Input type="tel" value={f.authorMobile} onChange={set("authorMobile")} placeholder="+91 98765 43210" required disabled={!!existing} /></div>
      </div>
    </fieldset>

    <fieldset className="space-y-3 rounded-md border bg-card p-4"><legend className="px-1 text-sm font-semibold">Paper</legend>
      <div><Label>Paper title</Label><Input value={f.title} onChange={set("title")} onBlur={fixFont("title")} required /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {tracks.length > 0 && <div><Label>Theme</Label><select value={f.track} onChange={set("track")} className="h-10 w-full rounded-md border bg-background px-3 text-sm">{tracks.map((t) => <option key={t}>{t}</option>)}</select></div>}
        <div><Label>Presentation</Label><select value={f.presentationType} onChange={set("presentationType")} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="oral">Oral (speaking)</option><option value="poster">Poster</option></select></div>
      </div>
      <div><div className="flex justify-between"><Label>Abstract</Label><span className={`text-xs ${over ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{words} / {wordLimit} words</span></div>
        <Textarea rows={9} value={f.abstractText} onChange={set("abstractText")} onBlur={fixFont("abstractText")} required />{over && <p className="mt-1 text-xs text-destructive">Please shorten it to {wordLimit} words.</p>}</div>
      <div><Label>Keywords (comma separated)</Label><Input value={f.keywords} onChange={set("keywords")} onBlur={fixFont("keywords")} placeholder="e.g. water, health, rural" /></div>
    </fieldset>

    <fieldset className="space-y-3 rounded-md border bg-card p-4"><legend className="px-1 text-sm font-semibold">Co-authors</legend>
      {co.map((c, i) => <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input placeholder="Name" value={c.name} onChange={(e) => setCo(co.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
        <Input placeholder="Institution" value={c.affiliation} onChange={(e) => setCo(co.map((x, j) => j === i ? { ...x, affiliation: e.target.value } : x))} />
        <Button type="button" variant="ghost" size="icon" aria-label="Remove co-author" onClick={() => setCo(co.filter((_, j) => j !== i))}><Trash2 /></Button></div>)}
      {co.length < 10 && <Button type="button" variant="outline" size="sm" onClick={() => setCo([...co, { name: "", affiliation: "", email: "" }])}><Plus />Add co-author</Button>}
    </fieldset>

    {!existing && <fieldset className="space-y-3 rounded-md border bg-card p-4"><legend className="px-1 text-sm font-semibold">Diagram / graph (optional, 1 picture)</legend>
      <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const x = e.target.files?.[0] ?? null; if (x && x.size > 2_800_000) { setErr("Picture is too large (max 2.5 MB)."); return; } setFig(x); }} />
      {fig && <div><Label>Picture caption</Label><Input value={f.figureCaption} onChange={set("figureCaption")} placeholder="Figure 1: …" required /></div>}
    </fieldset>}

    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
    <Button size="lg" className="w-full" disabled={busy || over}>{busy && <LoaderCircle className="animate-spin" />}{existing ? "Preview & save" : "Preview & send"}</Button>
    {existing && <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>Cancel</Button>}
  </form>;
}
