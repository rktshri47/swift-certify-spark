import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, LoaderCircle, Maximize2, Minimize2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { coverKind, dateRange, endInserts, frontInserts, frontPageCount, hasBackCover, messageFace, type CoverKind } from "@/lib/souvenir-rules";

export type SouvenirSnapshot = {
  compiledAt: string;
  config: { title: string; subtitle: string; isbn: string; volume: string; coverRef: string | null;
    coverMode?: CoverKind | undefined; coverArtRef?: string | null | undefined;
    backCover?: { mode: "none" | "designed" | "own"; imageRef: string | null; text: string } | undefined;
    inserts?: { id: string; label: string; imageRef: string | null; place: "front" | "end" }[] | undefined;
    messages: { id: string; kind: "text" | "letterhead"; name: string; designation: string; text: string; photoRef: string | null; imageRef: string | null }[];
    committee: { group: string; names: string }[] };
  event: { title: string; startDate: string; endDate?: string | null | undefined; venue: string | null; organizationName: string; logoRef: string | null;
    partners?: { name: string; role: string; logoRef: string | null }[] | undefined };
  abstracts: { id: string; submissionNo: string; title: string; track: string; type: string; authors: { name: string; affiliation: string }[]; abstract: string; keywords: string[]; figureRef: string | null; figureCaption: string }[];
};

// A4 at 96 px per inch; content box leaves ~19 mm margins.
const W = 794, H = 1123, PAD_X = 72, PAD_TOP = 64, PAD_BOTTOM = 64, HEAD = 28, FOOT = 28;
const BODY_H = H - PAD_TOP - PAD_BOTTOM - HEAD - FOOT;
const TOC_LINES = 30, INDEX_LINES = 40, MAX_PER_PAGE = 3;

// Screen-only zoom for the A4 pages; the PDF is always captured at full size.
const ScaleContext = createContext(1);
export const fitScale = (width: number) => (width > 0 ? Math.min(1, width / W) : 1);

type Block = { kind: "track"; name: string } | { kind: "abs"; a: SouvenirSnapshot["abstracts"][number] };

function blocksOf(s: SouvenirSnapshot): Block[] {
  const out: Block[] = []; let last: string | null = null;
  const sorted = [...s.abstracts].sort((x, y) => (x.track || "").localeCompare(y.track || "") || x.title.localeCompare(y.title));
  for (const a of sorted) { if ((a.track || "") !== last) { last = a.track || ""; if (last) out.push({ kind: "track", name: last }); } out.push({ kind: "abs", a }); }
  return out;
}

export function SouvenirBook({ snapshot, urls, fileName }: { snapshot: SouvenirSnapshot; urls: Record<string, string>; fileName: string }) {
  const blocks = useMemo(() => blocksOf(snapshot), [snapshot]);
  const measureRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(""); const bookRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null); const [stageW, setStageW] = useState(0); const [fit, setFit] = useState(true);

  useLayoutEffect(() => {
    const el = stageRef.current; if (!el) return;
    const read = () => setStageW(el.clientWidth);
    read(); const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = fit ? fitScale(stageW) : 1;

  useLayoutEffect(() => {
    const el = measureRef.current; if (!el) return;
    const measure = () => setHeights(Array.from(el.children).map((c) => (c as HTMLElement).offsetHeight + 18));
    const imgs = Array.from(el.querySelectorAll("img")); let left = imgs.length;
    if (!left) measure(); else imgs.forEach((i) => { const done = () => { left -= 1; if (left <= 0) measure(); }; if (i.complete) done(); else { i.onload = done; i.onerror = done; } });
  }, [blocks]);

  const layout = useMemo(() => {
    if (!heights) return null;
    const pages: Block[][] = []; let cur: Block[] = []; let used = 0; let count = 0;
    blocks.forEach((b, i) => {
      const h = heights[i] ?? 200;
      const needsBreak = cur.length > 0 && (used + h > BODY_H || (b.kind === "abs" && count >= MAX_PER_PAGE) || (b.kind === "track" && used + h + 160 > BODY_H));
      if (needsBreak) { pages.push(cur); cur = []; used = 0; count = 0; }
      cur.push(b); used += h; if (b.kind === "abs") count += 1;
    });
    if (cur.length) pages.push(cur);
    const front = frontPageCount(snapshot.config);
    const tocEntries = blocks.length;
    const tocPages = Math.max(1, Math.ceil(tocEntries / TOC_LINES));
    const bodyStart = front + tocPages + 1;
    const pageOf = new Map<string, number>(); const trackPage = new Map<string, number>();
    pages.forEach((p, i) => p.forEach((b) => { if (b.kind === "abs") pageOf.set(b.a.id, bodyStart + i); else if (!trackPage.has(b.name)) trackPage.set(b.name, bodyStart + i); }));
    const authors = new Map<string, Set<number>>();
    for (const a of snapshot.abstracts) for (const au of a.authors) { if (!au.name.trim()) continue; const k = au.name.trim(); if (!authors.has(k)) authors.set(k, new Set()); authors.get(k)!.add(pageOf.get(a.id)!); }
    const index = [...authors.entries()].sort(([a], [b]) => a.localeCompare(b, "en", { sensitivity: "base" })).map(([name, ps]) => ({ name, pages: [...ps].sort((x, y) => x - y) }));
    return { pages, front, tocPages, bodyStart, pageOf, trackPage, index, indexStart: bodyStart + pages.length };
  }, [heights, blocks, snapshot]);

  async function downloadPdf() {
    const root = bookRef.current; if (!root) return;
    setBusy("Preparing…");
    try {
      await pagesToPdf(root, fileName, (i, n) => setBusy(`Page ${i} of ${n}…`));
    } catch (e) { console.error(e); alert("The PDF could not be made. Please try again."); }
    finally { setBusy(""); }
  }

  const s = snapshot; const cfg = s.config; const title = cfg.title || "Souvenir & Book of Abstracts";
  const u = (r: string | null | undefined) => (r ? urls[r] : undefined);
  let pageNo = 0; const next = () => (pageNo += 1);
  const fronts = frontInserts(cfg.inserts); const ends = endInserts(cfg.inserts); const back = hasBackCover(cfg);

  return <div ref={stageRef} className="w-full min-w-0">
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Button onClick={() => void downloadPdf()} disabled={!!busy || !layout}>{busy ? <LoaderCircle className="animate-spin" /> : <Download />}{busy || "Download PDF"}</Button>
      <Button variant="outline" onClick={() => setFit((f) => !f)} aria-label={fit ? "Show actual size" : "Fit to screen"}>{fit ? <Maximize2 /> : <Minimize2 />}{fit ? "100%" : "Fit"}</Button>
      {layout && <span className="text-sm text-muted-foreground">{layout.indexStart + Math.max(1, Math.ceil(layout.index.length / INDEX_LINES)) - 1 + ends.length + (back ? 1 : 0)} pages · {s.abstracts.length} abstracts</span>}
    </div>

    {/* Hidden measuring column: same width and type sizes as the real page body. */}
    <div ref={measureRef} aria-hidden style={{ position: "absolute", left: -10000, top: 0, width: W - 2 * PAD_X }} className="print-fonts text-ink">
      {blocks.map((b, i) => <div key={i}>{b.kind === "track" ? <TrackHead name={b.name} /> : <AbstractBlock a={b.a} url={u(b.a.figureRef)} />}</div>)}
    </div>

    {!layout ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Arranging pages…</p> :
    <ScaleContext.Provider value={scale}>
    <div ref={bookRef} className="print-fonts space-y-4 overflow-x-auto pb-6 sm:space-y-6">
      {/* Cover */}
      <Page n={next()} cover><CoverFace config={cfg} event={s.event} urls={urls} /></Page>

      {cfg.messages.map((m) => { const face = messageFace(m); return <Page key={m.id} n={next()} head={s.event.title} title={title} full={face !== "text"}>
        {face === "letter" ? <img src={u(m.imageRef)} alt={m.name} crossOrigin="anonymous" className="size-full object-contain" /> : face === "missing" ? <p>Letter missing</p> : <MessageBody m={m} photo={u(m.photoRef)} />}
      </Page>; })}

      {cfg.committee.some((c) => c.names.trim()) && <Page n={next()} head={s.event.title} title={title}>
        <h2 className="text-center font-display text-3xl font-semibold text-primary">Organising Committee</h2>
        <div className="mt-8 space-y-6">{cfg.committee.filter((c) => c.names.trim()).map((c, i) => <div key={i} className="text-center"><p className="text-sm font-semibold uppercase tracking-wider text-primary">{c.group}</p>
          <p className="mt-2 whitespace-pre-line text-[15px] leading-7">{c.names}</p></div>)}</div>
      </Page>}

      {fronts.map((x) => <Page key={x.id} n={next()} full><img src={u(x.imageRef)} alt={x.label} crossOrigin="anonymous" className="size-full object-contain" /></Page>)}

      {Array.from({ length: layout.tocPages }, (_, t) => <Page key={`toc${t}`} n={next()} head={s.event.title} title={title}>
        {t === 0 && <h2 className="mb-6 text-center font-display text-3xl font-semibold text-primary">Contents</h2>}
        <ul className="space-y-1.5 text-[13px]">{blocks.slice(t * TOC_LINES, (t + 1) * TOC_LINES).map((b, i) => b.kind === "track"
          ? <li key={i} className="flex justify-between pt-2 font-semibold uppercase tracking-wide text-primary"><span>{b.name}</span><span>{layout.trackPage.get(b.name)}</span></li>
          : <li key={i} className="flex gap-2"><span className="min-w-0 flex-1"><span className="font-medium">{b.a.title}</span><span className="italic text-ink-muted"> — {b.a.authors.map((x) => x.name).join(", ")}</span></span><span className="tabular-nums">{layout.pageOf.get(b.a.id)}</span></li>)}</ul>
      </Page>)}

      {layout.pages.map((p, i) => <Page key={`b${i}`} n={next()} head={s.event.title} title={title}>
        {p.map((b, j) => <div key={j} style={{ marginBottom: 18 }}>{b.kind === "track" ? <TrackHead name={b.name} /> : <AbstractBlock a={b.a} url={u(b.a.figureRef)} />}</div>)}
      </Page>)}

      {Array.from({ length: Math.max(1, Math.ceil(layout.index.length / INDEX_LINES)) }, (_, t) => <Page key={`ix${t}`} n={next()} head={s.event.title} title={title}>
        {t === 0 && <h2 className="mb-6 text-center font-display text-3xl font-semibold text-primary">Author Index</h2>}
        <ul className="columns-2 gap-8 text-[13px]">{layout.index.slice(t * INDEX_LINES, (t + 1) * INDEX_LINES).map((x) => <li key={x.name} className="flex justify-between gap-2 break-inside-avoid py-0.5"><span>{x.name}</span><span className="tabular-nums">{x.pages.join(", ")}</span></li>)}</ul>
      </Page>)}

      {ends.map((x) => <Page key={x.id} n={next()} full><img src={u(x.imageRef)} alt={x.label} crossOrigin="anonymous" className="size-full object-contain" /></Page>)}
      {back && <Page n={0} cover><BackFace config={cfg} event={s.event} urls={urls} /></Page>}
    </div>
    </ScaleContext.Provider>}
  </div>;
}

type Cfg = SouvenirSnapshot["config"]; type Ev = SouvenirSnapshot["event"];
const whenWhere = (e: Ev) => [dateRange(e.startDate, e.endDate), e.venue].filter(Boolean).join(" · ");

/** Every A4 page under `root` becomes one page of a print-size PDF. */
export async function pagesToPdf(root: HTMLElement, fileName: string, onPage?: (i: number, n: number) => void) {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-souvenir-page]"));
  for (const [i, n] of nodes.entries()) {
    onPage?.(i + 1, nodes.length);
    const img = await toJpeg(n, { pixelRatio: 3.125, quality: 0.92, cacheBust: true, width: W, height: H, style: { margin: "0", transform: "none", boxShadow: "none" } });
    if (i > 0) pdf.addPage();
    pdf.addImage(img, "JPEG", 0, 0, 210, 297);
  }
  pdf.save(fileName);
}

/** The front cover: the organizer's own picture, an AI picture with the title set in type over it, or the simple designed cover. */
export function CoverFace({ config: cfg, event, urls }: { config: Cfg; event: Ev; urls: Record<string, string> }) {
  const u = (r: string | null | undefined) => (r ? urls[r] : undefined);
  const kind = coverKind(cfg); const title = cfg.title || "Souvenir & Book of Abstracts"; const logo = u(event.logoRef);
  if (kind === "own" && u(cfg.coverRef)) return <img src={u(cfg.coverRef)} alt="Cover" crossOrigin="anonymous" className="absolute inset-0 size-full object-cover" />;
  if (kind === "art" && u(cfg.coverArtRef)) return <>
    <img src={u(cfg.coverArtRef)} alt="" crossOrigin="anonymous" className="absolute inset-0 size-full object-cover" />
    <div className="absolute inset-0 flex flex-col items-center p-12 text-center">
      <div className="flex max-w-full items-center gap-4 rounded-md bg-paper/90 px-6 py-3 shadow-sm">{logo && <img src={logo} alt="" crossOrigin="anonymous" className="h-16 shrink-0 object-contain" />}
        <p className="text-base font-semibold uppercase tracking-widest text-primary">{event.organizationName}</p></div>
      <div className="mt-24 w-full max-w-[580px] rounded-md bg-paper/90 px-10 py-12 shadow-md">
        <p className="font-display text-5xl font-semibold leading-tight">{title}</p>
        <div className="mx-auto my-7 h-0.5 w-24 bg-primary" />
        <p className="font-display text-3xl leading-snug">{event.title}</p>
        {cfg.subtitle && <p className="mt-4 text-lg text-ink-muted">{cfg.subtitle}</p>}
        <p className="mt-8 text-lg">{whenWhere(event)}</p>
      </div>
      {(cfg.volume || cfg.isbn) && <div className="mt-auto rounded bg-paper/90 px-4 py-1.5 text-sm text-ink-muted">{[cfg.volume, cfg.isbn && `ISBN/ISSN: ${cfg.isbn}`].filter(Boolean).join(" · ")}</div>}
    </div></>;
  return <div className="flex h-full flex-col items-center justify-center border-4 border-double border-primary p-10 text-center">
    {logo && <img src={logo} alt="" crossOrigin="anonymous" className="mb-6 h-24 object-contain" />}
    <p className="text-lg font-semibold uppercase tracking-widest text-primary">{event.organizationName}</p>
    <p className="mt-16 font-display text-5xl font-semibold leading-tight">{title}</p>
    <p className="mt-8 font-display text-3xl">{event.title}</p>
    {cfg.subtitle && <p className="mt-4 text-lg text-ink-muted">{cfg.subtitle}</p>}
    <p className="mt-16 text-lg">{whenWhere(event)}</p>
    <div className="mt-auto text-sm text-ink-muted">{cfg.volume && <p>{cfg.volume}</p>}{cfg.isbn && <p>ISBN/ISSN: {cfg.isbn}</p>}</div>
  </div>;
}

/** The back cover: the organizer's own picture (an advertisement, say) or contact lines with the partners named in event settings. */
function BackFace({ config: cfg, event, urls }: { config: Cfg; event: Ev; urls: Record<string, string> }) {
  const u = (r: string | null | undefined) => (r ? urls[r] : undefined); const b = cfg.backCover;
  if (b?.mode === "own") return <img src={u(b.imageRef)} alt="Back cover" crossOrigin="anonymous" className="absolute inset-0 size-full object-cover" />;
  const partners = event.partners ?? [];
  return <div className="flex h-full flex-col items-center border-4 border-double border-primary p-10 text-center">
    <div className="mt-10">{u(event.logoRef) && <img src={u(event.logoRef)} alt="" crossOrigin="anonymous" className="mx-auto mb-5 h-20 object-contain" />}
      <p className="text-lg font-semibold uppercase tracking-widest text-primary">{event.organizationName}</p>
      {b?.text.trim() && <p className="mt-5 whitespace-pre-line text-[15px] leading-7 text-ink-muted">{b.text}</p>}</div>
    {partners.length > 0 && <div className="mt-16 w-full"><p className="text-sm font-semibold uppercase tracking-wider text-primary">With the support of</p>
      <div className="mt-6 flex flex-wrap justify-center gap-x-10 gap-y-8">{partners.map((p, i) => <div key={i} className="w-40">{u(p.logoRef) && <img src={u(p.logoRef)} alt="" crossOrigin="anonymous" className="mx-auto mb-2 h-16 object-contain" />}
        <p className="text-sm font-medium">{p.name}</p>{p.role && <p className="text-xs text-ink-muted">{p.role}</p>}</div>)}</div></div>}
    <div className="mt-auto text-sm text-ink-muted"><p className="font-medium text-ink">{event.title}</p><p>{whenWhere(event)}</p>{cfg.isbn && <p>ISBN/ISSN: {cfg.isbn}</p>}</div>
  </div>;
}

type Message = Cfg["messages"][number];
function MessageBody({ m, photo, toSign }: { m: Message; photo: string | undefined; toSign?: boolean }) {
  return <div className="flex h-full flex-col">
    <h2 className="text-center font-display text-3xl font-semibold text-primary">Message</h2>
    <div className="mt-6 flex items-center gap-5">{photo && <img src={photo} alt="" crossOrigin="anonymous" className="size-28 rounded-full object-cover" />}
      <div><p className="text-xl font-semibold">{m.name}</p><p className="text-ink-muted">{m.designation}</p></div></div>
    <p className="mt-8 whitespace-pre-line text-justify text-[15px] leading-7">{m.text}</p>
    <div className="mt-auto text-right">{toSign && <div className="mb-2 ml-auto h-24 w-60 border-b border-ink-muted" />}<p className="font-semibold">{m.name}</p><p className="text-sm text-ink-muted">{m.designation}</p></div>
  </div>;
}

/** One actual-size message page with room to sign, for printing and sending to the writer. */
export function MessageSignSheet({ m, photo, eventTitle, title }: { m: Message; photo: string | undefined; eventTitle: string; title: string }) {
  return <ScaleContext.Provider value={1}><Page n={0} head={eventTitle} title={title}><MessageBody m={m} photo={photo} toSign /></Page></ScaleContext.Provider>;
}

/** A small live picture of the front cover for the editing screen. */
export function CoverPreview({ config, event, urls, width }: { config: Cfg; event: Ev; urls: Record<string, string>; width: number }) {
  return <ScaleContext.Provider value={width / W}><Page n={0} cover><CoverFace config={config} event={event} urls={urls} /></Page></ScaleContext.Provider>;
}

function TrackHead({ name }: { name: string }) {
  return <h2 className="border-b-2 border-primary pb-1 font-display text-2xl font-semibold text-primary">{name}</h2>;
}

function AbstractBlock({ a, url }: { a: SouvenirSnapshot["abstracts"][number]; url: string | undefined }) {
  const affs = [...new Set(a.authors.map((x) => x.affiliation).filter(Boolean))];
  return <article>
    <h3 style={{ fontSize: "14pt", lineHeight: 1.25 }} className="font-bold">{a.title}</h3>
    <p style={{ fontSize: "11pt" }} className="mt-1 italic">{a.authors.map((x) => `${x.name}${x.affiliation && affs.length > 1 ? `^${affs.indexOf(x.affiliation) + 1}` : ""}`).join(", ").replace(/\^(\d)/g, (_, d) => "¹²³⁴⁵⁶⁷⁸⁹"[Number(d) - 1] ?? "")}</p>
    {affs.length > 0 && <p style={{ fontSize: "9.5pt" }} className="text-ink-muted">{affs.map((x, i) => `${affs.length > 1 ? "¹²³⁴⁵⁶⁷⁸⁹"[i] ?? "" : ""}${x}`).join("; ")}</p>}
    <p style={{ fontSize: "10pt", lineHeight: 1.5 }} className="mt-2 whitespace-pre-line text-justify">{a.abstract}</p>
    {url && <figure className="mx-auto mt-3 text-center" style={{ width: "45%" }}><img src={url} alt={a.figureCaption} crossOrigin="anonymous" className="w-full" /><figcaption style={{ fontSize: "9pt" }} className="mt-1 italic">{a.figureCaption}</figcaption></figure>}
    {a.keywords.length > 0 && <p style={{ fontSize: "9.5pt" }} className="mt-2"><b>Keywords:</b> {a.keywords.join(", ")}</p>}
    <p style={{ fontSize: "8pt" }} className="mt-1 text-ink-muted">{a.submissionNo} · {a.type === "poster" ? "Poster" : "Oral"}</p>
  </article>;
}

function Page({ n, children, head, title, cover, full }: { n: number; children: React.ReactNode; head?: string | undefined; title?: string | undefined; cover?: boolean; full?: boolean }) {
  const scale = useContext(ScaleContext);
  return <div className="mx-auto shrink-0 overflow-hidden shadow-lg" style={{ width: W * scale, height: H * scale }}>
  <div data-souvenir-page className="relative overflow-hidden bg-paper text-ink" style={{ width: W, height: H, transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: "top left" }}>
    {cover ? <div className="absolute inset-0 p-10">{children}</div> : <>
      {!full && <div className="absolute flex justify-between border-b text-[10px] uppercase tracking-wider text-ink-muted" style={{ left: PAD_X, right: PAD_X, top: PAD_TOP - 24, height: HEAD }}><span className="truncate">{head}</span><span className="truncate">{title}</span></div>}
      <div className="absolute overflow-hidden" style={full ? { inset: 24 } : { left: PAD_X, right: PAD_X, top: PAD_TOP + HEAD - 10, height: BODY_H }}>{children}</div>
      <div className="absolute text-center text-[11px] text-ink-muted" style={{ left: 0, right: 0, bottom: PAD_BOTTOM - 36 }}>{n || ""}</div>
    </>}
  </div>
  </div>;
}
