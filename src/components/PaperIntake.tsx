import { useState } from "react";
import { FileUp, LoaderCircle, Plus } from "@/components/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { addPapersByStaff } from "@/lib/abstract.functions";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { readAbstractFile } from "@/lib/abstract-file";
import { fileAuthors, lintPapers, normalizeMobile, type PaperRow } from "@/lib/abstract-import";
import { CoAuthorFields, type Co } from "@/components/CoAuthorFields";
import { countWords } from "@/lib/abstract-rules";
import { parseCsv } from "@/lib/csv";
import { normalizeText } from "@/lib/legacy-hindi";

type Common = { eventId: string; tracks: string[]; wordLimit: number; allowAi: boolean; cost: number; onDone: () => void };
const select = "h-9 w-full rounded-md border bg-background px-3 text-sm";

/** One paper the organizer received by email or on paper: typed in, or filled from the author's Word/PDF file. */
export function AddPaper({ eventId, tracks, wordLimit, allowAi, cost, onDone }: Common) {
  const blank = { title: "", track: tracks[0] ?? "", presentationType: "oral" as "oral" | "poster", abstractText: "", keywords: "", authorName: "", authorEmail: "", authorMobile: "", authorAffiliation: "" };
  const [open, setOpen] = useState(false); const [f, setF] = useState(blank); const [co, setCo] = useState<Co[]>([]);
  const [fromFile, setFromFile] = useState(false); const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false); const [reading, setReading] = useState(false); const [msg, setMsg] = useState("");
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  // Old Hindi fonts (Kruti Dev etc.) are changed to standard Hindi when the box loses focus.
  const fixFont = (k: "title" | "abstractText") => () => { const n = normalizeText(f[k]); if (n.converted) setF((p) => ({ ...p, [k]: n.text })); };
  const words = countWords(f.abstractText);

  const refreshCredits = useRefreshCredits();
  async function fill(file: File) {
    setReading(true); setMsg("");
    try {
      const got = await readAbstractFile(file, eventId, allowAi, true);
      if (!got.ok) { setMsg(got.message); return; }
      // An author already typed here stays the main author; the others named in the file become co-authors.
      const typed = f.authorName.trim(); const fit = typed ? fileAuthors({ name: typed, email: f.authorEmail }, got.fields.authors) : null;
      const main = fit ? fit.self : got.fields.authors[0];
      setF((p) => ({ ...p, title: got.fields.title || p.title, abstractText: got.fields.abstract || p.abstractText, keywords: got.fields.keywords.join(", ") || p.keywords,
        authorName: p.authorName || main?.name || "", authorAffiliation: p.authorAffiliation || main?.affiliation || "", authorEmail: p.authorEmail || main?.email || "" }));
      setCo(fit ? fit.coAuthors : got.fields.authors.slice(1, 11)); setFromFile(true);
      setMsg(fit?.missing ? `This file does not name ${typed}. Please check it is the right paper.` : "Filled from the file. Please check every box, and the co-authors, before saving.");
    } catch { setMsg("We could not read this file. Please type the details."); } finally { setReading(false); refreshCredits(); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const authorMobile = normalizeMobile(f.authorMobile); const authorEmail = f.authorEmail.trim().toLowerCase();
    if (f.title.trim().length < 5) return setMsg("Please enter the paper title.");
    if (f.authorName.trim().length < 2) return setMsg("Please enter the author's name.");
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(authorEmail)) return setMsg("Please enter a valid email.");
    if (!authorMobile) return setMsg("Please enter a valid mobile number.");
    const text = f.abstractText.trim();
    if (text.length > 0 && text.length < 30) return setMsg("The abstract is too short. Paste the full text, or leave it empty to add it later.");
    setBusy(true);
    try {
      const r = await addPapersByStaff({ data: { eventId, notify, rows: [{ ...f, authorEmail, authorMobile, keywords: f.keywords.split(/[,;]/).map((k) => k.trim()).filter(Boolean).slice(0, 8), coAuthors: co.map((c) => ({ name: c.name.trim(), affiliation: c.affiliation.trim(), email: c.email.trim().toLowerCase() })).filter((c) => c.name), fromFile }] } });
      if (r.added || r.filled) { toast.success(r.added ? `Paper added · ${r.numbers[0]}` : "Abstract added to this author's waiting paper"); setF(blank); setCo([]); setFromFile(false); setOpen(false); onDone(); }
      else setMsg(r.reasons[0] ?? "Could not add this paper.");
    } catch { setMsg("Could not add. Please check the details and try again."); } finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setMsg(""); }}>
    <DialogTrigger asChild><Button size="sm"><Plus />Add</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] max-w-2xl overflow-auto">
      <DialogHeader><DialogTitle>Add a paper</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">For a paper you received by email or at the desk. Choose the author's Word file and the boxes fill themselves.</p>
      <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm">
        {reading ? <LoaderCircle className="size-4 animate-spin" /> : <FileUp className="size-4" />}Fill from the author's file
        <input type="file" accept=".docx,.pdf,application/pdf" className="hidden" disabled={reading} onChange={(e) => { const x = e.target.files?.[0]; if (x) void fill(x); e.target.value = ""; }} />
      </label>
      <p className="-mt-2 text-xs text-muted-foreground">Word files are read free.{allowAi ? ` A PDF${cost > 0 ? `, or a Word file we cannot read clearly, may use ${cost} credits` : " also works"}.` : ""}</p>
      <form className="space-y-3" onSubmit={(e) => void save(e)}>
        <div><Label>Paper title</Label><Input value={f.title} onChange={set("title")} onBlur={fixFont("title")} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Author's name</Label><Input value={f.authorName} onChange={set("authorName")} /></div>
          <div><Label>Institution</Label><Input value={f.authorAffiliation} onChange={set("authorAffiliation")} /></div>
          <div><Label>Email</Label><Input type="email" value={f.authorEmail} onChange={set("authorEmail")} /></div>
          <div><Label>Mobile</Label><Input inputMode="tel" value={f.authorMobile} onChange={set("authorMobile")} /></div>
          {tracks.length > 0 && <div><Label>Theme</Label><select className={select} value={f.track} onChange={set("track")}>{tracks.map((t) => <option key={t}>{t}</option>)}</select></div>}
          <div><Label>Presentation</Label><select className={select} value={f.presentationType} onChange={set("presentationType")}><option value="oral">Oral</option><option value="poster">Poster</option></select></div>
        </div>
        <div><div className="flex justify-between"><Label>Abstract <span className="font-normal text-muted-foreground">(can be added later)</span></Label><span className={`text-xs ${words > wordLimit ? "text-destructive" : "text-muted-foreground"}`}>{words} / {wordLimit} words</span></div>
          <Textarea rows={7} value={f.abstractText} onChange={set("abstractText")} onBlur={fixFont("abstractText")} /></div>
        <div><Label>Keywords</Label><Input placeholder="Separate with commas" value={f.keywords} onChange={set("keywords")} /></div>
        <CoAuthorFields value={co} onChange={setCo} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />Email the submission number to the author</label>
        {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
        <Button type="submit" disabled={busy || reading}>{busy && <LoaderCircle className="animate-spin" />}Add paper</Button>
      </form>
    </DialogContent>
  </Dialog>;
}

/** Many papers at once from a Google Form sheet or any spreadsheet saved as CSV. */
export function ImportPapers({ eventId, tracks, wordLimit, onDone, open, setOpen }: Common & { open: boolean; setOpen: (o: boolean) => void }) {
  const [rows, setRows] = useState<PaperRow[]>([]); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const good = rows.filter((r) => !r.problems.length); const bad = rows.filter((r) => r.problems.length);
  const long = good.filter((r) => countWords(r.abstractText) > wordLimit).length;

  async function onFile(file: File) {
    setMsg("");
    if (!/\.csv$/i.test(file.name)) return setMsg("Please choose a CSV file. In Google Sheets use File → Download → CSV.");
    const parsed = lintPapers(parseCsv(await file.text()), tracks);
    if (!parsed.length) return setMsg("No papers found. The first row must be the column titles.");
    setRows(parsed);
  }
  async function submit() {
    setBusy(true); setMsg("");
    try {
      let added = 0, filled = 0, skipped = 0; const names: string[] = [];
      for (let i = 0; i < good.length; i += 300) {
        const r = await addPapersByStaff({ data: { eventId, notify: false, rows: good.slice(i, i + 300).map(({ line: _l, problems: _p, ...row }) => row) } });
        added += r.added; filled += r.filled; skipped += r.skipped; names.push(...r.skippedNames);
      }
      const parts = [`Added ${added} paper${added === 1 ? "" : "s"}.`];
      if (filled) parts.push(`${filled} waiting paper${filled === 1 ? "" : "s"} got the abstract.`);
      if (skipped) parts.push(`${skipped} were already here and were kept as they are${names.length ? `: ${names.slice(0, 10).join(", ")}${skipped > 10 ? "…" : ""}` : ""}.`);
      setMsg(parts.join(" ")); setRows([]); onDone();
    } catch { setMsg("The import failed. Please check the file and try again."); } finally { setBusy(false); }
  }
  function sample() {
    const csv = "Title,Author Name,Email,Mobile,Institution,Theme,Presentation,Abstract,File Link,Keywords\n\"Indian Knowledge Tradition and Artificial Intelligence\",Asha Rao,asha@example.com,9876543210,City College,,Oral,\"Paste the full abstract text here. It can run over several lines inside the quotes.\",,\"AI, Education\"\n";
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })); a.download = "utsara-papers-sample.csv"; a.click();
  }

  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setRows([]); setMsg(""); } }}>
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-auto">
      <DialogHeader><DialogTitle>Import a sheet of papers</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Only for a separate sheet of abstracts (for example a Google Form used just for papers). If paper titles are in your registration sheet, import that sheet under People — the papers are listed here by themselves. Files received by email: use Add.</p>
      <p className="text-xs text-muted-foreground">Needed columns: Title, Author name, Email, Mobile. Abstract, File link, Institution, Theme, Presentation and Keywords are optional. No emails are sent.</p>
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm"><FileUp className="size-4" />Choose CSV file<input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) void onFile(x); e.target.value = ""; }} /></label>
        <Button type="button" variant="ghost" size="sm" onClick={sample}>Sample</Button>
      </div>
      {rows.length > 0 && <>
        <p className="text-sm"><strong className="text-primary">{good.length} ready</strong>{bad.length > 0 && <> · <strong className="text-destructive">{bad.length} need fixing</strong> (will be left out)</>}{long > 0 && <> · {long} over {wordLimit} words (you can shorten them after import)</>}</p>
        <div className="max-h-80 overflow-auto rounded-2xl border text-xs">
          {[...bad, ...good].map((r) => <div key={r.line} className="grid grid-cols-[40px_1fr_auto] gap-2 border-b p-2 last:border-b-0">
            <span className="text-muted-foreground">#{r.line}</span>
            <span className="min-w-0"><span className="block truncate font-medium">{r.title || "—"}</span><span className="block truncate text-muted-foreground">{r.authorName || "—"} · {r.authorEmail || "—"}</span></span>
            <span className={r.problems.length ? "text-destructive" : "text-muted-foreground"}>{r.problems.length ? r.problems.join(", ") : r.abstractText ? "OK" : r.link ? "file link" : "abstract awaited"}</span>
          </div>)}
        </div>
        <Button disabled={busy || !good.length} onClick={() => void submit()}>{busy && <LoaderCircle className="animate-spin" />}Add {good.length} paper{good.length === 1 ? "" : "s"}</Button>
      </>}
      {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
    </DialogContent>
  </Dialog>;
}
