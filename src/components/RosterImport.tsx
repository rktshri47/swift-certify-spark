import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, Languages, LoaderCircle } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getEventTemplate } from "@/lib/template.functions";
import { NAME_LANGUAGES, langInfo } from "@/lib/languages";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { importParticipants, transliterateNames } from "@/lib/staff-data.functions";
import { parseCsv } from "@/lib/csv";
import { parsePaymentStatus, type ImportPaymentStatus } from "@/lib/roster-fee";
import { sheetPaperReader, type SheetPaper } from "@/lib/abstract-import";

type UserType = "student" | "professional" | "delegate" | "volunteer";
type Row = { line: number; name: string; nameLocal: string | null; mobile: string; email: string; organization: string | null; designation: string | null; guardianName: string | null; userType: UserType; feeCategory: string | null; payment: ImportPaymentStatus | null; paper: SheetPaper | null; problems: string[]; fixes: string[] };

const aliases: Record<string, string[]> = {
  name: ["name", "full name", "name english", "participant name", "name_english"],
  nameLocal: ["hindi name", "name hindi", "name devanagari", "name_devanagari", "local name", "name in local language", "regional name"],
  mobile: ["mobile", "phone", "mobile number", "mobile_number", "contact", "whatsapp"],
  email: ["email", "email address", "e-mail", "mail"],
  organization: ["organization", "organisation", "school", "college", "institution", "organization_or_school"],
  designation: ["designation", "grade", "class", "role", "designation_or_grade"],
  guardianName: ["father name", "father's name", "father’s name", "father / guardian name", "father/guardian name", "guardian name", "parent name", "guardian_name", "father_name", "पिता का नाम", "अभिभावक का नाम"],
  userType: ["type", "user type", "user_type"],
  feeCategory: ["fee category", "fee slab", "slab", "fee tier", "category", "fee_category"],
  payment: ["payment status", "fee status", "payment", "paid", "payment_status"],
};

function lint(cells: string[][]): Row[] {
  const header = (cells[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (k: string) => header.findIndex((h) => aliases[k]?.includes(h));
  const idx = Object.fromEntries(Object.keys(aliases).map((k) => [k, col(k)])) as Record<keyof typeof aliases, number>;
  const seenM = new Set<string>(); const seenE = new Map<string, number>();
  // Paper columns of a Google Form sheet (title, presenting yes/no, theme, file link) are read from the same row.
  const readPaper = sheetPaperReader(cells[0] ?? []);
  return cells.slice(1).map((r, i) => {
    const get = (k: string) => { const column = idx[k]; return column !== undefined && column >= 0 ? (r[column] ?? "").trim() : ""; };
    const problems: string[] = []; const fixes: string[] = [];
    const rawName = get("name").replace(/\s+/g, " ");
    const name = rawName === rawName.toUpperCase() || rawName === rawName.toLowerCase() ? rawName.toLowerCase().replace(/\b\p{L}/gu, (m) => m.toUpperCase()) : rawName;
    if (name !== rawName && rawName) fixes.push("name capitalised");
    if (name.length < 2) problems.push("name missing");
    let mobile = get("mobile").replace(/[\s\-().]/g, "");
    if (/^0\d{10}$/.test(mobile)) mobile = mobile.slice(1);
    if (/^91\d{10}$/.test(mobile)) mobile = `+${mobile}`;
    if (/^[6-9]\d{9}$/.test(mobile)) { mobile = `+91${mobile}`; fixes.push("+91 added"); }
    if (mobile && !/^\+[1-9]\d{7,14}$/.test(mobile)) problems.push("mobile invalid");
    else if (mobile && seenM.has(mobile)) problems.push("duplicate mobile in file"); else if (mobile) seenM.add(mobile);
    const email = get("email").toLowerCase().replace(/\s/g, "");
    if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) problems.push("email invalid");
    else if (/@(gmial|gamil|gmai|gmal)\.com$/.test(email)) problems.push("email looks misspelt (gmail?)");
    if (email && seenE.has(email)) problems.push("duplicate email in file");
    if (email) seenE.set(email, (seenE.get(email) ?? 0) + 1);
    if (get("guardianName").length > 120) problems.push("father / guardian name too long");
    const t = get("userType").toLowerCase();
    const userType: UserType = (["student", "professional", "delegate", "volunteer"] as const).find((x) => t.startsWith(x)) ?? "delegate";
    const rawPay = get("payment"); const payment = parsePaymentStatus(rawPay);
    if (rawPay && !payment) problems.push("payment status not understood (use Paid, Pending or Exempt)");
    const feeCategory = get("feeCategory") || null;
    return { line: i + 2, name, nameLocal: get("nameLocal") || null, mobile, email, organization: get("organization") || null, designation: get("designation") || null, guardianName: get("guardianName") || null, userType, feeCategory, payment, paper: readPaper && name.length >= 2 ? readPaper(r, name) : null, problems, fixes };
  });
}

export function RosterImport({ eventId, onDone }: { eventId: string; onDone: () => void }) {
  const run = useServerFn(importParticipants); const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [rows, setRows] = useState<Row[]>([]); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [attended, setAttended] = useState(false);
  const tpl = useQuery({ queryKey: ["template", eventId], queryFn: () => getEventTemplate({ data: { eventId } }), enabled: open });
  const mode = tpl.data?.layout.nameMode ?? "bilingual";
  const [lang, setLang] = useState("hi"); const [autoWrite, setAutoWrite] = useState(true); const [converting, setConverting] = useState(false);
  useEffect(() => { if (tpl.data) { setLang(tpl.data.layout.nameLanguage ?? "hi"); setAutoWrite(tpl.data.layout.nameMode !== "english_only"); } }, [tpl.data]);
  const translit = useServerFn(transliterateNames);
  async function convert(list: Row[], language: string) {
    const need = list.filter((r) => !r.problems.length && !r.nameLocal);
    if (!need.length) return list;
    setConverting(true); setMsg(`Writing names in ${langInfo(language).name}…`);
    const map = new Map<number, string>();
    try {
      for (let i = 0; i < need.length; i += 300) {
        const chunk = need.slice(i, i + 300);
        const r = await translit({ data: { language, names: chunk.map((x) => x.name) } });
        if (!r.ok) { setMsg(r.message); break; }
        chunk.forEach((x, j) => { const name = r.names[j]; if (name) map.set(x.line, name); });
      }
      if (map.size) setMsg(`${map.size} names written in ${langInfo(language).name}. Please check them below; you can correct any name.`);
    } catch { setMsg("Names could not be converted right now. You can still add the list."); } finally { setConverting(false); }
    return list.map((r) => { const name = map.get(r.line); return name ? { ...r, nameLocal: name, fixes: [...r.fixes, "name auto-written"] } : r; });
  }
  const setLocal = (line: number, v: string) => setRows((rs) => rs.map((r) => (r.line === line ? { ...r, nameLocal: v || null } : r)));
  const good = rows.filter((r) => !r.problems.length); const bad = rows.filter((r) => r.problems.length); const papers = good.filter((r) => r.paper).length;
  async function onFile(f: File) {
    setMsg("");
    if (!/\.csv$/i.test(f.name)) return setMsg("Please choose a CSV file. In Excel use File → Save As → CSV.");
    const parsed = lint(parseCsv(await f.text()));
    if (!parsed.length) return setMsg("No attendee rows found. The first row must be the column titles.");
    setRows(parsed);
    if (autoWrite && lang !== "en") setRows(await convert(parsed, lang));
  }
  async function submit() {
    setBusy(true); setMsg("");
    try {
      const r = await run({ data: { eventId, markAttended: attended, source: "excel", rows: good.map(({ name, nameLocal, mobile, email, organization, designation, guardianName, userType, feeCategory, payment, paper }) => ({ name, nameLocal, mobile, email, organization, designation, guardianName, userType, ...(paper ? { paper } : {}), ...(payment || feeCategory ? { fee: { category: feeCategory, status: payment ?? "pending" } } : {}) })) } });
      if (r.ok) {
        const parts = [`Added ${r.added} new attendees.`];
        if (r.skipped) parts.push(`${r.skipped} were already registered (same mobile or email) and were kept as they are${r.skippedNames.length ? `: ${r.skippedNames.slice(0, 10).join(", ")}${r.skipped > 10 ? "…" : ""}` : ""}.`);
        if (r.markedExisting) parts.push(`${r.markedExisting} of them were marked attended.`);
        if (r.papers) { parts.push(`${r.papers} paper${r.papers === 1 ? " is" : "s are"} now listed under Papers.`); void qc.invalidateQueries({ queryKey: ["event-papers", eventId] }); }
        setMsg(parts.join(" ")); setRows([]); onDone();
      } else setMsg(r.message);
    } catch { setMsg("The import failed. Please check the file and try again."); } finally { setBusy(false); }
  }
  function template() {
    const csv = "Name,Mobile,Email,Organization,Designation,Father / Guardian name,Type,Fee Category,Payment Status,Paper Title,Paper File Link\nAarav Sharma,9876543210,aarav@example.com,Delhi Public School,Class 10,,student,Student,Paid,,\nPriya Verma,9876543211,priya@example.com,City College,Professor,,professional,Faculty,Pending,Indian Knowledge Tradition and Artificial Intelligence,\nRahul Singh,9876543212,rahul@example.com,City College,Guest,,delegate,,Exempt,,\n";
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })); a.download = "cergema-attendees-template.csv"; a.click();
  }
  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setRows([]); setMsg(""); } }}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><FileUp />Import</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-auto">
      <DialogHeader><DialogTitle>Import attendees from a spreadsheet</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Name is required. Mobile, Email, Hindi name, Organization, Designation / Role, Father / Guardian name, Type, Fee Category and Payment Status (Paid / Pending / Exempt) are optional. Paid entries stay in the event accounts. Each person gets a Registration ID. No emails are sent.</p>
      <p className="text-sm text-muted-foreground">Does your Google Form sheet also ask about papers? Keep those columns (Paper title, Presenting yes/no, Theme, Co-authors, file link) — presenters are listed under Papers too, so you need not enter them again.</p>
      <div className="flex flex-wrap gap-2">
        <div className="w-full space-y-2 rounded-2xl bg-muted/50 p-3 text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={autoWrite} onChange={(e) => setAutoWrite(e.target.checked)} /><span>Write names in another language automatically <span className="block text-xs text-muted-foreground">Your file needs names in English only. {mode === "english_only" ? "This event's certificate currently prints English names only." : "Choose the language used on this event's certificate."}</span></span></label>
          {autoWrite && <div className="flex flex-wrap items-center gap-2"><Select value={lang} onValueChange={setLang}><SelectTrigger className="h-9 w-56" aria-label="Name language"><SelectValue /></SelectTrigger><SelectContent>{NAME_LANGUAGES.map((g) => <SelectItem key={g.code} value={g.code}>{g.name} · {g.native}</SelectItem>)}</SelectContent></Select>
            {rows.length > 0 && <Button type="button" size="sm" variant="outline" disabled={converting} onClick={async () => setRows(await convert(rows.map((r) => (r.fixes.includes("name auto-written") ? { ...r, nameLocal: null, fixes: r.fixes.filter((f) => f !== "name auto-written") } : r)), lang))}>{converting ? <LoaderCircle className="animate-spin" /> : <Languages />}Write names again</Button>}</div>}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm"><FileUp className="size-4" />Choose CSV file<input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} /></label>
        <Button type="button" variant="ghost" size="sm" onClick={template}>Download sample file</Button>
      </div>
      {rows.length > 0 && <>
        <p className="text-sm"><strong className="text-primary">{good.length} ready</strong>{bad.length > 0 && <> · <strong className="text-destructive">{bad.length} need fixing</strong> (will be left out)</>}{papers > 0 && <> · {papers} with a paper</>}</p>
        <div className="max-h-80 overflow-auto rounded-2xl border text-xs">
          {[...bad, ...good].map((r) => <div key={r.line} className="grid grid-cols-[40px_1fr_auto] gap-2 border-b p-2 last:border-b-0">
            <span className="text-muted-foreground">#{r.line}</span>
            <span className="min-w-0"><span className="block truncate">{r.name || "—"} · {r.mobile || "—"} · {r.email || "—"}</span>{r.paper && !r.problems.length && <span className="mt-1 block truncate text-primary">Paper: {r.paper.titleAwaited ? "title awaited" : r.paper.title}{r.paper.link ? " · file link" : ""}{r.paper.coAuthors.length ? ` · +${r.paper.coAuthors.length} co-author${r.paper.coAuthors.length === 1 ? "" : "s"}` : ""}</span>}{(r.feeCategory || r.payment) && <span className="mt-1 flex flex-wrap gap-1">{r.feeCategory && <span className="rounded bg-muted px-1.5 py-0.5">{r.feeCategory}</span>}{r.payment && <span className={`rounded px-1.5 py-0.5 ${r.payment === "paid" ? "bg-primary/15 text-primary" : r.payment === "exempt" ? "bg-secondary text-secondary-foreground" : "bg-destructive/10 text-destructive"}`}>{r.payment === "paid" ? "Paid" : r.payment === "exempt" ? "Exempt" : "Pending"}</span>}</span>}{!r.problems.length && autoWrite && <Input className="mt-1 h-7 text-xs" lang={lang} placeholder={`Name in ${langInfo(lang).name}`} value={r.nameLocal ?? ""} onChange={(e) => setLocal(r.line, e.target.value)} />}</span>
            <span className={r.problems.length ? "text-destructive" : "text-muted-foreground"}>{r.problems.length ? r.problems.join(", ") : r.fixes.join(", ") || "OK"}</span>
          </div>)}
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={attended} onChange={(e) => setAttended(e.target.checked)} /><span>Mark everyone in this file as attended <span className="block text-xs text-muted-foreground">Use this when the event is over and this is your attendance list. They become eligible for certificates right away.</span></span></label>
        <Button disabled={busy || converting || !good.length} onClick={() => void submit()}>{busy && <LoaderCircle className="animate-spin" />}Add {good.length} attendees</Button>
      </>}
      {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
    </DialogContent>
  </Dialog>;
}
