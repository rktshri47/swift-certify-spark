import { PanelSkeleton } from "@/components/PageEnter";
import { PageTitle } from "@/components/PageTitle";
import { QuotaNote } from "@/components/QuotaNote";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { AlignCenter, Eye, ImagePlus, LoaderCircle, Lock, LockOpen, Minus, Move, Plus, Save, Sparkles, Trash2, Upload, X } from "@/components/icons";
import { CertificateDragLayer, type DragItem } from "@/components/CertificateDragLayer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import { AiWriter } from "@/components/AiWriter";
import { SignatureCleaner } from "@/components/SignatureCleaner";
import { PartnerLogoLink } from "@/components/PartnerLogoLink";
import { AiBackgroundStudio } from "@/components/AiBackgroundStudio";
import { aiCompleteCertificate } from "@/lib/template.functions";
import { AiColours, chosenColours, NO_COLOURS, type AiColourChoice } from "@/components/AiColours";
import { useRefreshCredits } from "@/hooks/use-refresh-credits";
import { MAX_INSTRUCTIONS } from "@/lib/ai-guidance";
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { getStaffEvents, getStaffRoster, uploadPartnerLogo } from "@/lib/staff-data.functions";
import { langInfo } from "@/lib/languages";
import { PHRASE_LANGUAGES } from "@/lib/certificate-phrases";
import { getEventTemplate, saveEventPartners, saveEventTemplate, saveOrgSignatories, setOrganizationLogo, uploadTemplateImage, type Partner, type Signatory } from "@/lib/template.functions";
import { defaultLayout, FONT_CHOICES, keepSavedSignatures, nameSettingsFor, signatureScale, signatureSpread, PRESET_PREFIX, PRESET_THEMES, sampleLocalName, suggestPreset, type FontKey, type LogoItem, type TemplateLayout } from "@/lib/certificate-template";
import { PictureFitControls, usePictureSize } from "@/components/PictureFitControls";
import { CENTRED, pictureTooSmall } from "@/lib/picture-fit";
import { defaultQr, isQrInside, qrInside } from "@/lib/certificate-safe-area";
import { buildCertificateText, DEFAULT_INCLUDE, eventDateText, type CertInclude } from "@/lib/certificate-content";

function FontPick({ value, onChange, label }: { value: FontKey; onChange: (f: FontKey) => void; label: string }) {
  return <Select value={value} onValueChange={(v) => onChange(v as FontKey)}>
    <SelectTrigger className="h-9 flex-1" aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent>{(Object.keys(FONT_CHOICES) as FontKey[]).map((f) => <SelectItem key={f} value={f}><span style={{ fontFamily: FONT_CHOICES[f].stack }}>{FONT_CHOICES[f].label}</span></SelectItem>)}</SelectContent>
  </Select>;
}

/** Size with one-step smaller / bigger buttons, so a finger can make a fine change that a slider alone cannot. */
function SizeRow({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Number(Math.min(max, Math.max(min, v)).toFixed(4)));
  return <div className="space-y-1.5"><Label>{label}</Label>
    <div className="flex items-center gap-2">
      <Button type="button" size="icon" variant="outline" className="size-9 shrink-0" aria-label="Smaller" disabled={value <= min} onClick={() => set(value - step)}><Minus /></Button>
      <Slider className="flex-1" min={min} max={max} step={step} value={[value]} onValueChange={(v) => set(v[0] ?? value)} />
      <Button type="button" size="icon" variant="outline" className="size-9 shrink-0" aria-label="Bigger" disabled={value >= max} onClick={() => set(value + step)}><Plus /></Button>
    </div></div>;
}

/** Classic certificate ink colours for one-tap choice; the box at the end opens any other colour. */
const INK_COLOURS = [{ name: "Navy", hex: "#1b365d" }, { name: "Gold", hex: "#996515" }, { name: "Charcoal", hex: "#222222" }, { name: "Maroon", hex: "#6b1d2f" }, { name: "Green", hex: "#1e4d2b" }];
function ColourRow({ value, onChange, label }: { value: string; onChange: (c: string) => void; label: string }) {
  return <div className="flex items-center gap-2">
    {INK_COLOURS.map((c) => <button key={c.hex} type="button" aria-label={`${label}: ${c.name}`} aria-pressed={value.toLowerCase() === c.hex} onClick={() => onChange(c.hex)}
      className={`size-8 shrink-0 rounded-full border transition ${value.toLowerCase() === c.hex ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : ""}`} style={{ backgroundColor: c.hex }} />)}
    <Input type="color" className="ml-auto h-9 w-12 shrink-0 p-1" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: other`} />
  </div>;
}

type Target = string; // "name" | "secondary" | "qr" | `sig${n}` | `logo${n}`

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}
const LOGO_SLOTS = [{ x: 0.13, y: 0.13 }, { x: 0.87, y: 0.13 }, { x: 0.5, y: 0.1 }, { x: 0.3, y: 0.13 }, { x: 0.7, y: 0.13 }, { x: 0.5, y: 0.93 }];

/** Balanced top row: 1 centred, 2 in the corners, 3+ evenly spaced; all at the same height. */
// Main organization logo always sits in the centre; partner logos alternate left/right around it.
function arrangeLogos(logos: LogoItem[], mainRef?: string | null): LogoItem[] {
  const mi = mainRef ? logos.findIndex((l) => l.imageUrl === mainRef) : -1;
  const main = mi >= 0 ? logos[mi]! : null;
  const rest = logos.filter((_, i) => i !== mi);
  const size = logos.length > 4 ? 0.07 : 0.08;
  const out: LogoItem[] = [];
  if (main) out.push({ ...main, x: 0.5, y: 0.11, size: size + 0.015 });
  const gap = rest.length > 2 ? 0.13 : 0.3;
  rest.forEach((g, i) => {
    const side = i % 2 === 0 ? -1 : 1, step = Math.floor(i / 2) + 1;
    const off = main ? gap * step : (rest.length === 1 ? 0 : gap * (step - 0.5));
    out.push({ ...g, y: 0.11, size, x: Math.min(0.9, Math.max(0.1, 0.5 + side * off)) });
  });
  return out;
}

export function CertificateDesigner({ eventId: initialId, embedded = false }: { eventId?: string | undefined; embedded?: boolean }) {
  const fetchEvents = useServerFn(getStaffEvents);
  const fetchTemplate = useServerFn(getEventTemplate);
  const save = useServerFn(saveEventTemplate);
  const upload = useServerFn(uploadTemplateImage);
  const saveOrgLogo = useServerFn(setOrganizationLogo);
  const saveLibrary = useServerFn(saveOrgSignatories);
  const savePartners = useServerFn(saveEventPartners);
  const uploadPartner = useServerFn(uploadPartnerLogo);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [newPartner, setNewPartner] = useState<{ name: string; role: string; file: File | null; logoRef?: string; logoUrl?: string } | null>(null);
  const [library, setLibrary] = useState<Signatory[]>([]);
  const [autoFilled, setAutoFilled] = useState("");
  const eventsQuery = useQuery({ queryKey: ["staff-events"], queryFn: () => fetchEvents() });
  const events = eventsQuery.data ?? [];
  const [eventId, setEventId] = useState(initialId ?? "");
  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);
  // Never refetch in the background: a refetch would overwrite unsaved fonts, colours and positions.
  const tplQuery = useQuery({ queryKey: ["template", eventId], queryFn: () => fetchTemplate({ data: { eventId } }), enabled: !!eventId, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });

  const [movable, setMovable] = useState(false);
  const [panel, setPanel] = useState("content");
  const [showPreview, setShowPreview] = useState(false);
  const qc = useQueryClient();
  const [id, setId] = useState<string | null>(null);
  const [title, setTitle] = useState("Participation certificate");
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [background, setBackground] = useState<string | null>(null);
  const [layout, setLayout] = useState<TemplateLayout>(defaultLayout);
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [orgLogo, setOrgLogo] = useState<string | null>(null);
  const [target, setTarget] = useState<Target>("name");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState({ text: "", good: false });
  const msg = note.text;
  /** Problems stay until closed; good news closes by itself. */
  const setMsg = (text: string) => setNote({ text, good: false });
  const say = (text: string) => setNote({ text, good: true });
  useEffect(() => {
    if (!note.good || !note.text) return;
    const timer = window.setTimeout(() => setNote({ text: "", good: false }), 7000);
    return () => window.clearTimeout(timer);
  }, [note]);
  const [pendingSig, setPendingSig] = useState<File | null>(null);
  const [newSig, setNewSig] = useState<{ name: string; title: string; file: File | null } | null>(null);
  const fetchRoster = useServerFn(getStaffRoster);
  const rosterQuery = useQuery({ queryKey: ["designer-roster", eventId], queryFn: () => fetchRoster({ data: { eventId } }), enabled: !!eventId, staleTime: 60_000 });
  const [previewAs, setPreviewAs] = useState("sample");
  const issuedCount = tplQuery.data?.issuedCount ?? 0;
  const [override, setOverride] = useState(false);
  useEffect(() => { setOverride(false); setPreviewAs("sample"); setMovable(false); setNewSig(null); setNewPartner(null); setMsg(""); }, [eventId]);

  useEffect(() => {
    const t = tplQuery.data; if (!t) return;
    const withPictures = t.layout.signatures.map((g) => { const m = (t.signatories ?? []).find((x) => x.name.trim().toLowerCase() === g.name.trim().toLowerCase()); return m && m.imageUrl && !g.imageUrl ? { ...g, imageUrl: m.imageUrl } : g; });
    // Names that are not saved in Settings (older versions added speakers by themselves) leave the design, unless certificates are already issued or the design is locked.
    const cleaned = t.id && !t.issuedCount && !t.layout.locked ? keepSavedSignatures(withPictures, t.signatories ?? []) : { signatures: withPictures, removed: 0 };
    setId(t.id); setTitle(t.title); setOrientation(t.orientation); setBackground(t.backgroundUrl); setLayout({ ...t.layout, ...(!t.id && !t.issuedCount ? { personalDetails: true, ...(t.groupsEnabled ? { groupDisplay: "name" as const } : {}), footer: "inside" as const, qr: defaultQr(t.layout.qr, t.backgroundUrl, t.orientation) } : {}), logos: t.layout.logos ?? [], signatures: cleaned.signatures }); setSigned(t.signed); setOrgLogo(t.orgLogo); setLibrary(t.signatories ?? []); setPartners(t.partners ?? []);
    if (cleaned.removed) setMsg("Names that are not in your saved signatures were removed. Check the Signatures card, then save the design.");
    setEditing(false);
  }, [tplQuery.data]);

  const event = events.find((e) => e.id === eventId);
  const orgLanguages = tplQuery.data?.orgLanguages ?? ["en", "hi"];
  // Only the organization's chosen local languages that have ready sentences; keep a saved choice visible.
  const savedLocal = (layout.certLanguage ?? "en").split("+").find((c) => c !== "en");
  const certLocalLanguages = [...new Set([...orgLanguages.filter((c) => c !== "en" && PHRASE_LANGUAGES.includes(c)), ...(savedLocal ? [savedLocal] : [])])];
  const resolve = (v: string | null) => (v && v.startsWith("asset:") ? signed[v] ?? null : v);
  const previewTemplate = useMemo(() => ({
    orientation, backgroundUrl: resolve(background),
    layout: { ...layout, signatures: layout.signatures.map((s) => ({ ...s, imageUrl: resolve(s.imageUrl) })), logos: (layout.logos ?? []).map((l) => ({ ...l, imageUrl: resolve(l.imageUrl) ?? "" })).filter((l) => l.imageUrl) },
  }), [orientation, background, layout, signed]);

  const ownPicture = background && !background.startsWith(PRESET_PREFIX) ? resolve(background) : null;
  const pictureSize = usePictureSize(ownPicture);
  /** A newly chosen picture fills the page by cropping. A picture saved earlier stays stretched until the organiser changes it. */
  function putPicture(ref: string) { setBackground(ref); setLayout((l) => ({ ...l, backgroundFit: CENTRED })); }
  async function uploadImage(file: File, kind: "background" | "signature" | "logo", sigIndex?: number) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setMsg("Use a PNG, JPG or WebP picture."); return null; }
    if (file.size > 3 * 1024 * 1024) { setMsg("Pictures must be under 3 MB."); return null; }
    setBusy(true); setMsg("");
    try {
      const r = await upload({ data: { eventId, kind, contentType: file.type as "image/png", base64: await fileToBase64(file) } });
      if (!r.ok) { setMsg(r.message); return null; }
      setSigned((m) => ({ ...m, [r.ref]: r.url }));
      if (kind === "background") putPicture(r.ref);
      if (kind === "signature") setLayout((l) => ({ ...l, signatures: l.signatures.map((s, j) => (j === sigIndex ? { ...s, imageUrl: r.ref } : s)) }));
      return r.ref;
    } catch { setMsg("The picture could not be uploaded."); return null; } finally { setBusy(false); }
  }

  /** Publish successful saves immediately; refresh only on the next visit, never over an active draft. */
  async function syncSavedTemplate(savedId: string, savedLayout: TemplateLayout) {
    const queryKey = ["template", eventId];
    await qc.cancelQueries({ queryKey, exact: true });
    qc.setQueryData<Awaited<ReturnType<typeof fetchTemplate>>>(queryKey, (previous) => previous ? {
      ...previous, id: savedId, title, orientation, backgroundUrl: background,
      layout: savedLayout, signed, orgLogo, signatories: library, partners,
    } : previous);
    await qc.invalidateQueries({ queryKey, exact: true, refetchType: "none" });
  }

  async function onSave() {
    setBusy(true); setMsg("");
    try {
      const r = await save({ data: { eventId, id, title, orientation, backgroundUrl: background, layout, confirmAfterIssue: override } });
      if (r.ok) { setId(r.id); await syncSavedTemplate(r.id, layout); say("Design saved. All certificates for this event will now use it."); } else setMsg(r.message);
    } catch { setMsg("The design could not be saved. Check the signature names and try again."); } finally { setBusy(false); }
  }

  const protectedByIssue = issuedCount > 0 && !override;
  const locked = !!layout.locked || protectedByIssue;
  function allowChange() {
    if (!window.confirm(`Careful: ${issuedCount} people already have this certificate. If you change the design or signatures, their certificate will also show the new design when opened or checked online. Change it anyway?`)) return;
    setOverride(true); say("You can now change the design. Saving will record this change.");
  }
  async function setLock(next: boolean) {
    if (next && !window.confirm("Lock this design as final? No one can change it until it is unlocked.")) return;
    setBusy(true); setMsg("");
    const nextLayout = { ...layout, locked: next };
    try {
      const r = await save({ data: { eventId, id, title, orientation, backgroundUrl: background, layout: nextLayout, confirmAfterIssue: issuedCount > 0 } });
      if (!r.ok) return setMsg(r.message);
      setId(r.id); setLayout(nextLayout); setEditing(false);
      await syncSavedTemplate(r.id, nextLayout);
      say(next ? "Design locked. Unlock it whenever you need to change something." : "Design unlocked. You can edit it again.");
    } catch { setMsg("Could not change the lock. Try again."); } finally { setBusy(false); }
  }

  async function uploadBackground(file: File) {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      setMsg("Reading PDF…");
      try { const { pdfFirstPageToImage } = await import("@/lib/pdf-to-image"); file = await pdfFirstPageToImage(file); }
      catch { setMsg("Could not read this PDF. Please export it as PNG or JPG."); return; }
    }
    await uploadImage(file, "background");
  }
  const runComplete = useServerFn(aiCompleteCertificate); const refreshCredits = useRefreshCredits();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const [aiColours, setAiColours] = useState<AiColourChoice>(NO_COLOURS); const [aiWish, setAiWish] = useState("");
  async function designWithAi() {
    const logos = layout.logos ?? [], sigs = layout.signatures;
    const brief = [
      `Event: ${event?.title ?? ""}`, `Organizer: ${event?.organizationName ?? ""}`,
      partners.length ? `In association with: ${partners.map((p) => `${p.name}${p.role ? ` (${p.role})` : ""}`).join(", ")}` : "",
      `Certificate title: ${layout.heading || "Certificate of Participation"}`, layout.subtitle ? `Subtitle: ${layout.subtitle}` : "",
      `Body text: ${layout.secondary.text}`, `Name printing: ${layout.nameMode} (${layout.nameLanguage})`,
      `Logos: ${logos.length}`, `Signatures: ${sigs.map((s) => `${s.name} – ${s.title}`).join("; ") || "none"}`, `Page: ${orientation}`,
    ].filter(Boolean).join("\n").slice(0, 3000);
    setAiBusy(true); setMsg(""); setAiMsg("");
    try {
      const r = await runComplete({ data: { eventId, orientation, brief, logos: logos.length, signatures: sigs.length, colours: chosenColours(aiColours), instructions: aiWish.trim() || undefined } });
      if (!r.ok) return setAiMsg(r.message);
      setSigned((m) => ({ ...m, [r.ref]: r.url })); putPicture(r.ref);
      const portrait = orientation === "portrait";
      const row = (n: number, y: number, span: number) => Array.from({ length: n }, (_, i) => ({ x: n === 1 ? 0.5 : 0.5 - span / 2 + (span * i) / (n - 1), y }));
      const logoPos = row(logos.length, portrait ? 0.09 : 0.12, logos.length > 3 ? 0.7 : 0.5);
      const sigPos = sigs.map((_, i) => ({ x: signatureSpread(sigs.length, i, portrait), y: portrait ? 0.8 : 0.82 }));
      setLayout((l) => ({ ...l,
        name: { ...l.name, x: 0.5, y: portrait ? 0.47 : 0.5, color: r.ink, font: r.nameFont },
        secondary: { ...l.secondary, x: 0.5, y: portrait ? 0.55 : 0.59, color: r.muted, font: r.bodyFont },
        qr: qrInside({ ...l.qr, x: 1, y: 1 }, r.ref, orientation, l.footer === "inside"),
        logos: (l.logos ?? []).map((g, i) => ({ ...g, ...logoPos[i]!, size: logos.length > 3 ? 0.08 : 0.1 })),
        signatures: l.signatures.map((g, i) => ({ ...g, ...sigPos[i]! })),
      }));
      say(`Your full certificate is ready. ${r.cost} credits used, ${r.balance} left. Tap any item on the certificate to adjust it, then save.`);
      document.getElementById("cert-preview")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch { setAiMsg("The result could not be confirmed. Check your wallet before trying again, or use a ready design."); } finally { setAiBusy(false); refreshCredits(); }
  }

  function applyPreset(pid: string) {
    const p = PRESET_THEMES.find((t) => t.id === pid); if (!p) return;
    setBackground(PRESET_PREFIX + pid);
    setLayout((l) => ({ ...l, name: { ...l.name, color: p.ink, font: p.nameFont, y: 0.49 }, secondary: { ...l.secondary, color: p.muted, font: p.bodyFont, y: 0.57 }, ...(l.footer === "inside" ? { qr: qrInside(l.qr, PRESET_PREFIX + pid, orientation, true) } : {}) }));
  }
  /** New designs keep the QR inside the frame and off the signatures when the page is turned; older ones stay exactly as they were saved. */
  function turnPage(o: "landscape" | "portrait") {
    setOrientation(o);
    setLayout((l) => (l.footer === "inside" ? { ...l, qr: defaultQr(l.qr, background, o), ...(l.signatures.length === 3 ? { signatures: l.signatures.map((s, i) => ({ ...s, x: signatureSpread(3, i, o === "portrait") })) } : {}) } : l));
  }

  const hasLogo = (ref: string) => (layout.logos ?? []).some((l) => l.imageUrl === ref);
  function toggleLogo(ref: string, label: string, on: boolean) {
    setLayout((l) => {
      if (!on) return { ...l, logos: arrangeLogos((l.logos ?? []).filter((x) => x.imageUrl !== ref), orgLogo) };
      if ((l.logos ?? []).length >= 6 || (l.logos ?? []).some((x) => x.imageUrl === ref)) return l;
      return { ...l, logos: arrangeLogos([...(l.logos ?? []), { ...LOGO_SLOTS[0]!, size: 0.1, label, imageUrl: ref }], orgLogo ?? (label === event?.organizationName ? ref : null)) };
    });
  }

  useEffect(() => {
    const t = tplQuery.data;
    if (t && !t.id && event && autoFilled !== eventId && orgLogo === t.orgLogo && library === t.signatories) {
      // A new design opens as a finished certificate: event text, logos, signatures, a fitting look and the name in the certificate's language.
      setAutoFilled(eventId); fillFromEvent(true); setTitle(`${event.title.slice(0, 100)} certificate`);
      if (!t.backgroundUrl) applyPreset(suggestPreset(event.title));
      setLayout((l) => ({ ...l, ...nameSettingsFor(l.certLanguage) }));
      say("Your certificate is ready from the event details. Pick another look or change anything, then save.");
    }
  });

  const sigKey = (s: { name: string }) => s.name.trim().toLowerCase();
  const isPicked = (g: Signatory) => layout.signatures.some((s) => sigKey(s) === sigKey(g));
  function togglePick(g: Signatory, on: boolean) {
    setLayout((l) => {
      if (!on) return { ...l, signatures: l.signatures.filter((s) => sigKey(s) !== sigKey(g)) };
      if (l.signatures.length >= 3 || l.signatures.some((s) => sigKey(s) === sigKey(g))) return l;
      const next = [...l.signatures, { x: 0.5, y: 0.82, name: g.name, title: g.title, imageUrl: g.imageUrl }];
      return { ...l, signatures: next.map((s, i) => ({ ...s, x: signatureSpread(next.length, i, orientation === "portrait") })) };
    });
  }
  async function persistLibrary(next: Signatory[], done: string) {
    setBusy(true);
    try { const r = await saveLibrary({ data: { eventId, signatories: next } }); if (!r.ok) { setMsg(r.message); return false; } setLibrary(next); say(done); void qc.invalidateQueries({ queryKey: ["signatories", eventId] }); return true; }
    catch { setMsg("The signature could not be saved."); return false; } finally { setBusy(false); }
  }
  /** A signature added here joins the saved list in Settings and is ticked for this certificate. */
  async function addSignatory() {
    if (!newSig) return;
    const name = newSig.name.trim(); if (!name) return;
    if (library.some((g) => sigKey(g) === sigKey({ name })) || layout.signatures.some((s) => sigKey(s) === sigKey({ name }))) return setMsg("This name is already in the list.");
    const full = layout.signatures.length >= 3;
    let ref: string | null = null;
    if (newSig.file) { ref = await uploadImage(newSig.file, "signature"); if (!ref) return; }
    const g: Signatory = { id: crypto.randomUUID(), name, title: newSig.title.trim(), imageUrl: ref };
    if (!(await persistLibrary([...library, g], full ? "Signature saved. Untick one to use it here — a certificate holds up to 3." : "Signature saved and added to this certificate."))) return;
    togglePick(g, true); setNewSig(null);
  }

  async function partnerLogo(file: File) {
    if (!event) return null;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setMsg("Use a PNG, JPG or WebP picture."); return null; }
    if (file.size > 2 * 1024 * 1024) { setMsg("Logos must be under 2 MB."); return null; }
    setBusy(true); setMsg("");
    try {
      const r = await uploadPartner({ data: { organizationId: event.organizationId, contentType: file.type as "image/png", base64: await fileToBase64(file) } });
      if (!r.ok) { setMsg(r.message); return null; }
      setSigned((m) => ({ ...m, [r.ref]: r.url })); return r.ref;
    } catch { setMsg("The logo could not be uploaded."); return null; } finally { setBusy(false); }
  }
  /** Co-hosts and sponsors changed here are saved to the event, so Settings shows the same list. */
  async function persistPartners(next: Partner[], done: string) {
    setBusy(true);
    try {
      const r = await savePartners({ data: { eventId, partners: next.filter((p) => p.name.trim()) } });
      if (!r.ok) { setMsg(r.message); return false; }
      setPartners(next); say(done); void qc.invalidateQueries({ queryKey: ["event-editor"] }); return true;
    } catch { setMsg("The co-host could not be saved."); return false; } finally { setBusy(false); }
  }
  async function addPartner() {
    if (!newPartner) return;
    const name = newPartner.name.trim(); if (!name) return;
    if (partners.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) return setMsg("This name is already in the list.");
    const ref = newPartner.file ? await partnerLogo(newPartner.file) : newPartner.logoRef ?? null;
    if (newPartner.file && !ref) return;
    if (!(await persistPartners([...partners, { name, role: newPartner.role.trim(), logoUrl: ref }], ref ? "Saved to the event and added to this certificate." : "Saved to the event. Add its logo to show it on the certificate."))) return;
    if (ref) toggleLogo(ref, name, true);
    setNewPartner(null);
  }
  async function setPartnerLogo(index: number, file: File) {
    const p = partners[index]; if (!p) return;
    const ref = await partnerLogo(file); if (!ref) return;
    if (!(await persistPartners(partners.map((x, j) => (j === index ? { ...x, logoUrl: ref } : x)), "Logo saved to the event and added to this certificate."))) return;
    if (p.logoUrl) toggleLogo(p.logoUrl, p.name, false);
    toggleLogo(ref, p.name, true);
  }

  const eventInfo = event ? { title: event.title, organizationName: event.organizationName, startDate: event.startDate, endDate: event.endDate, venueName: event.venueName, partnerNames: partners.map((p) => p.name), certificateBatch: event.certificateBatch } : null;
  const include = layout.include ?? DEFAULT_INCLUDE;
  function setInclude(key: keyof CertInclude, on: boolean) {
    if (!eventInfo) return;
    const next = { ...include, [key]: on };
    const t = buildCertificateText(eventInfo, next, layout.certLanguage);
    setLayout((l) => ({ ...l, include: next, heading: l.heading || t.heading, subtitle: t.subtitle, secondary: { ...l.secondary, text: t.body } }));
  }

  function setCertLanguage(v: string) {
    const first = v.split("+")[0] ?? "en";
    setLayout((l) => {
      const t = eventInfo ? buildCertificateText(eventInfo, l.include ?? DEFAULT_INCLUDE, v) : null;
      const names = nameSettingsFor(v);
      return { ...l, certLanguage: v, ...names, nameLanguage: names.nameLanguage ?? l.nameLanguage,
        ...(t ? { heading: t.heading, subtitle: t.subtitle, secondary: { ...l.secondary, text: t.body } } : {}),
        headingStyle: first !== "en" && l.headingStyle ? { ...l.headingStyle, font: "rozha" } : l.headingStyle };
    });
    say("Title, text, date and the name switched to the chosen language. You can still edit them.");
  }

  function fillFromEvent(silent = false) {
    if (!event || !eventInfo) return;
    setLayout((l) => {
      // Only the signatures saved in Settings sign a certificate; speakers are never added on their own.
      const sigs = library.length ? library.slice(0, 3).map((g, i, a) => ({ x: signatureSpread(a.length, i, orientation === "portrait"), y: 0.82, name: g.name, title: g.title, imageUrl: g.imageUrl })) : l.signatures;
      const inc = l.include ?? DEFAULT_INCLUDE;
      const t = buildCertificateText(eventInfo, inc, l.certLanguage);
      return { ...l, include: inc, smartCitation: true, heading: t.heading, subtitle: t.subtitle, secondary: { ...l.secondary, text: t.body }, signatures: sigs };
    });
    if (orgLogo && !hasLogo(orgLogo)) toggleLogo(orgLogo, event.organizationName, true);
    partners.filter((p) => p.logoUrl).forEach((p) => { if (!hasLogo(p.logoUrl!)) toggleLogo(p.logoUrl!, p.name, true); });
    say(silent ? "We filled this in from your event details." : "Filled text, signatures and logos from the event.");
  }

  // Approximate on-page boxes (fractions of the page) for the drag handles.
  const PW = orientation === "portrait" ? 2480 : 3508, PH = orientation === "portrait" ? 3508 : 2480;
  // Body text wraps at 76% of the page, so estimate wrapped lines (not only manual line breaks).
  const charsPerLine = Math.max(10, (0.76 * PW) / (layout.secondary.size * 2 * 0.5));
  const secLines = Math.max(1, layout.secondary.text.split("\n").reduce((n, t) => n + Math.max(1, Math.ceil(t.length / charsPerLine)), 0));
  const hst = layout.headingStyle ?? { x: 0.5, y: 0.26, scale: 1 }, sst = layout.subtitleStyle ?? { x: 0.5, y: 0.37, scale: 1 };
  const dragItems: DragItem[] = [
    ...(layout.heading?.trim() ? [{ key: "heading", label: "Title", x: hst.x, y: hst.y, w: 0.78, h: (92 * 2 * hst.scale * 1.3) / PH, anchor: "baseline" as const }] : []),
    ...(layout.subtitle?.trim() ? [{ key: "subtitle", label: "Subtitle / partners", x: sst.x, y: sst.y, w: 0.74, h: (32 * 2 * sst.scale * 1.6) / PH, anchor: "baseline" as const }] : []),
    { key: "name", label: "Name", x: layout.name.x, y: layout.name.y, w: 0.7, h: (layout.name.size * 2 * 1.3) / PH, anchor: "baseline" },
    { key: "secondary", label: "Body text", x: layout.secondary.x, y: layout.secondary.y, w: 0.78, h: (layout.secondary.size * 2 * (1.1 + (secLines - 1) * 1.4)) / PH, anchor: "baseline" },
    { key: "qr", label: "QR code", x: layout.qr.x, y: layout.qr.y, w: layout.qr.size, h: (layout.qr.size * PW) / PH, anchor: "center" },
    ...layout.signatures.map((s, i) => ({ key: `sig${i}`, label: s.name || `Signature ${i + 1}`, x: s.x, y: s.y + 0.012, w: (300 * 2 * signatureScale(s)) / PW, h: (230 * 2 * signatureScale(s)) / PH, anchor: "center" as const })),
    ...(layout.logos ?? []).map((l, i) => ({ key: `logo${i}`, label: l.label || `Logo ${i + 1}`, x: l.x, y: l.y, w: l.size, h: (l.size * PW * 0.6) / PH, anchor: "center" as const })),
  ];
  function moveItem(key: string, x: number, y: number) {
    setLayout((l) => {
      if (key === "name") return { ...l, name: { ...l.name, x, y } };
      if (key === "heading") return { ...l, headingStyle: { ...(l.headingStyle ?? { scale: 1 }), x, y } };
      if (key === "subtitle") return { ...l, subtitleStyle: { ...(l.subtitleStyle ?? { scale: 1 }), x, y } };
      if (key === "secondary") return { ...l, secondary: { ...l.secondary, x, y } };
      if (key === "qr") return { ...l, qr: { ...l.qr, x, y } };
      if (key.startsWith("logo")) { const i = Number(key.slice(4)); return { ...l, logos: (l.logos ?? []).map((g, j) => (j === i ? { ...g, x, y } : g)) }; }
      const i = Number(key.slice(3));
      return { ...l, signatures: l.signatures.map((s, j) => (j === i ? { ...s, x, y: y - 0.012 } : s)) };
    });
  }
  function centerSelected() { const it = dragItems.find((d) => d.key === target); if (it) moveItem(it.key, 0.5, it.y); }
  const setLogo = (i: number, p: Partial<LogoItem>) => setLayout((l) => ({ ...l, logos: (l.logos ?? []).map((g, j) => (j === i ? { ...g, ...p } : g)) }));

  const roster = rosterQuery.data ?? [];
  const realPick = roster.find((r) => r.id === previewAs);
  const sample = { certificateId: "CGM-2026-SAMPLE", nameEnglish: realPick?.name ?? "Aarav Sharma", nameLocal: realPick ? realPick.localName : sampleLocalName(layout.nameLanguage), eventTitle: event?.title ?? "Event", organizationName: event?.organizationName ?? "Organization", hash: "0".repeat(64), sample: true, poweredBy: !!tplQuery.data?.poweredBy, role: realPick?.role ?? "participant", roleDetail: realPick?.roleDetail ?? null, guardianName: realPick?.guardianName ?? null, recipientOrganization: realPick?.organization ?? null, designation: realPick?.designation ?? null, groupName: !tplQuery.data?.groupsEnabled ? null : realPick ? realPick.groupName : "Team Rudra", groupRole: realPick ? realPick.groupRole : "lead", certificateBatch: event?.certificateBatch ?? null };
  const nameLanguageName = langInfo(layout.nameLanguage ?? "hi").name;
  const missingLocal = layout.nameMode === "english_only" ? 0 : roster.filter((r) => !r.localName?.trim()).length;
  // Everything the AI needs to write a fitting sentence: what the certificate is, for which event, and who gets it.
  const citationContext = event ? [
    `Certificate title: ${layout.heading || "Certificate of Participation"}`, layout.subtitle ? `Sub-title / theme: ${layout.subtitle}` : "",
    `Event: ${event.title}`, `Organizer: ${event.organizationName}`,
    eventDateText(event.startDate, event.endDate, "en") ? `Date: ${eventDateText(event.startDate, event.endDate, "en")}` : "", event.venueName ? `Venue: ${event.venueName}` : "",
    partners.length ? `In association with: ${partners.map((p) => p.name).join(", ")}` : "",
    `Write in: ${(layout.certLanguage ?? "en").split("+").map((c) => langInfo(c).name).join(" and ")}`,
    `This sentence is for general participants${event.allowPapers || event.hasAwards ? `; ${[event.allowPapers && "paper presenters", event.hasAwards && "prize winners"].filter(Boolean).join(" and ")} get their own sentence automatically` : ""}.`,
    "The person's name is printed just above this sentence, so do not repeat it.",
  ].filter(Boolean).join("\n").slice(0, 1400) : "";
  const selectedLabel = dragItems.find((d) => d.key === target)?.label ?? "";

  return <main className={embedded ? "" : "mx-auto max-w-7xl p-4 pb-24 md:p-8"}>
    {embedded ? <p className="text-sm text-muted-foreground">Your certificate is made from the event details. Change anything you like, then save.</p> : <div className="flex flex-wrap items-end gap-3">
      <div className="mr-auto"><PageTitle>Certificate design</PageTitle>
        <p className="mt-1 text-sm text-muted-foreground">Each event has its own certificate, made from its details. Change anything you like, then save.</p></div>
      {events.length ? <div className="w-full sm:w-72"><StaffEventSelect events={events} value={eventId} onValueChange={setEventId} /></div> : <p className="text-sm text-muted-foreground">{eventsQuery.isLoading ? "Loading events…" : "No events are assigned to you."}</p>}
    </div>}
    {tplQuery.isError && <p className="mt-4 text-sm text-destructive">You cannot manage certificates for this event.</p>}
    {eventId && tplQuery.isLoading && <PanelSkeleton/>}
    {eventId && tplQuery.data && <>
      <Tabs value={panel} onValueChange={setPanel} className="mt-4">
        <div className="sticky top-16 z-30 -mx-2 flex flex-wrap items-center gap-2 bg-background/95 px-2 py-3 backdrop-blur">
          {!locked && <TabsList className="h-10 bg-transparent p-0">{([["content", "Content"], ["design", "Design"]] as const).map(([v, label]) => <TabsTrigger key={v} value={v} className="h-9 rounded-full px-3.5 sm:px-5 data-[state=active]:bg-frame data-[state=active]:text-frame-foreground data-[state=active]:shadow-none dark:data-[state=active]:bg-secondary">{label}</TabsTrigger>)}</TabsList>}
          <div className="ml-auto flex items-center gap-2">
            {!locked && id && <Button variant="outline" disabled={busy} aria-label="Lock final" className="max-sm:size-9 max-sm:p-0" onClick={() => void setLock(true)}><Lock /><span className="hidden sm:inline">Lock final</span></Button>}
            <Button variant="outline" aria-label="Preview" className="max-sm:size-9 max-sm:p-0" onClick={() => setShowPreview(true)}><Eye /><span className="hidden sm:inline">Preview</span></Button>
            {!locked && <Button aria-label="Save design" className="max-sm:px-3.5" disabled={busy} onClick={() => void onSave()}>{busy ? <LoaderCircle className="animate-spin" /> : <Save />}<span>Save<span className="max-sm:hidden"> design</span></span></Button>}
          </div>
          {msg && !locked && <DesignerMessage text={msg} onClose={() => setMsg("")} className="basis-full lg:hidden" />}
        </div>
      <div className={locked ? "mx-auto mt-3 max-w-3xl" : "mt-3 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]"}>
        <section id="cert-preview" className="min-w-0 scroll-mt-36 space-y-3 lg:sticky lg:top-36">
          {msg && !locked && <DesignerMessage text={msg} onClose={() => setMsg("")} className="hidden lg:flex" />}
          <div className="rounded-2xl border bg-card p-4 md:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="mr-auto font-semibold">Preview</h2>
              <div className="flex min-w-0 items-center gap-2">
            <Label className="text-xs">Check with</Label>
            <Select value={previewAs} onValueChange={setPreviewAs}>
              <SelectTrigger className="h-8 min-w-40 flex-1" aria-label="Preview with attendee"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="sample">Sample name (Aarav Sharma)</SelectItem>
                {[...roster].sort((a, b) => b.name.length - a.name.length).slice(0, 200).map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
            </Select>
              </div>
            </div>
          <div className="relative">
            <CertificateRenderer preview template={previewTemplate} participant={sample} />
            {!locked && <CertificateDragLayer movable={movable} items={dragItems} selected={editing ? target : ""} onSelect={(k) => { setTarget(k as Target); setEditing(true); }} onMove={(...a: Parameters<typeof moveItem>) => { setEditing(true); moveItem(...a); }} onDeselect={() => setEditing(false)} />}
          </div>
            {!locked && <div className="mt-4 flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{movable ? "Drag an item to move it." : "Positions are safe. Tap an item to change it."}</p>
            <Button size="sm" variant={movable ? "default" : "outline"} aria-pressed={movable} onClick={() => setMovable((m) => !m)}><Move />{movable ? "Done moving" : "Move items"}</Button>
            </div>}
          </div>
          {editing && !locked && <>
            <div className="space-y-3 rounded-2xl border border-primary/40 bg-card p-3">
              <div className="flex items-center justify-between gap-1"><p className="mr-auto text-sm font-semibold">{selectedLabel}</p><Button size="sm" variant="ghost" onClick={centerSelected}><AlignCenter />Center</Button><Button size="icon" variant="ghost" className="size-8" aria-label="Close" onClick={() => setEditing(false)}>✕</Button></div>
              {target === "name" && <><SizeRow label={`Size: ${layout.name.size}`} min={16} max={120} step={1} value={layout.name.size} onChange={(v) => setLayout((l) => ({ ...l, name: { ...l.name, size: v } }))} />
                <ColourRow label="Name colour" value={layout.name.color} onChange={(c) => setLayout((l) => ({ ...l, name: { ...l.name, color: c } }))} />
                <div className="flex"><FontPick value={layout.name.font ?? "serif"} onChange={(f) => setLayout((l) => ({ ...l, name: { ...l.name, font: f } }))} label="Name font" /></div>
                </>}
              {(target === "heading" || target === "subtitle") && (() => { const k2 = target === "heading" ? "headingStyle" : "subtitleStyle"; const cur = target === "heading" ? hst : sst;
                const set = (p: Partial<typeof cur>) => setLayout((l) => ({ ...l, [k2]: { ...cur, ...p } }));
                return <><SizeRow label={`Size: ${Math.round(cur.scale * 100)}%`} min={0.4} max={1.6} step={0.05} value={cur.scale} onChange={(v) => set({ scale: v })} />
                  <div className="flex"><FontPick value={cur.font ?? (target === "heading" ? layout.name.font ?? "serif" : "serif")} onChange={(f) => set({ font: f })} label={target === "heading" ? "Title font" : "Subtitle font"} /></div>
                  <p className="text-xs text-muted-foreground">Change the wording in Certificate details.</p></>; })()}
              {target === "secondary" && <><SizeRow label={`Size: ${layout.secondary.size}`} min={10} max={60} step={1} value={layout.secondary.size} onChange={(v) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, size: v } }))} />
                <ColourRow label="Text colour" value={layout.secondary.color} onChange={(c) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, color: c } }))} />
                <div className="flex"><FontPick value={layout.secondary.font ?? "serif"} onChange={(f) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, font: f } }))} label="Text font" /></div>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={layout.smartCitation ?? true} onChange={(e) => setLayout((l) => ({ ...l, smartCitation: e.target.checked }))} />Change this sentence automatically for presenters, winners, guests and other roles</label>
                <p className="text-xs text-muted-foreground">Change the wording in Certificate details.</p><Button size="sm" variant="ghost" onClick={() => { setTarget("name"); setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: "" } })); }}><Trash2 />Remove this line</Button></>}
              {target === "qr" && <><SizeRow label="Size" min={0.05} max={0.3} step={0.005} value={layout.qr.size} onChange={(v) => setLayout((l) => ({ ...l, qr: { ...l.qr, size: v } }))} /><p className="text-xs text-muted-foreground">Scanning it opens the certificate's verification page.</p></>}
              {target.startsWith("logo") && (() => { const i = Number(target.slice(4)); const g = (layout.logos ?? [])[i]; return g ? <><SizeRow label="Size" min={0.03} max={0.4} step={0.005} value={g.size} onChange={(v) => setLogo(i, { size: v })} />
                <Button size="sm" variant="ghost" onClick={() => { setTarget("name"); toggleLogo(g.imageUrl, "", false); }}><Trash2 />Remove logo</Button></> : null; })()}
              {target.startsWith("sig") && (() => { const i = Number(target.slice(3)); const g = layout.signatures[i]; return g ? <SizeRow label={`Size: ${Math.round(signatureScale(g) * 100)}%`} min={0.6} max={1.5} step={0.05} value={signatureScale(g)} onChange={(v) => setLayout((l) => ({ ...l, signatures: l.signatures.map((s, j) => (j === i ? { ...s, scale: v } : s)) }))} /> : null; })()}
              {target.startsWith("sig") && <p className="text-xs text-muted-foreground">Picture, name and designation change size together. Choose who signs in the Signatures section.</p>}{target.startsWith("sig") && <Button size="sm" variant="ghost" onClick={() => { const i = Number(target.slice(3)); setTarget("name"); setLayout((l) => ({ ...l, signatures: l.signatures.filter((_, j) => j !== i) })); }}><Trash2 />Remove signature</Button>}
            </div>
          </>}
          {!locked && !isQrInside(layout.qr, background, orientation, layout.footer === "inside") && <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs" role="status">
            <p className="min-w-0 flex-1">{background?.startsWith(PRESET_PREFIX) ? "The QR code touches the border of this design." : "The QR code is close to the edge and may touch the border. If your picture has a box for it, you can leave it there."}</p>
            <Button size="sm" variant="outline" onClick={() => setLayout((l) => ({ ...l, qr: qrInside(l.qr, background, orientation, l.footer === "inside") }))}>Move inside</Button></div>}
          {missingLocal > 0 && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs" role="status">{missingLocal} {missingLocal === 1 ? "person has" : "people have"} no {nameLanguageName} name yet, so {missingLocal === 1 ? "that name" : "those names"} will print in English. Add {missingLocal === 1 ? "it" : "them"} in the People list.</p>}
        {protectedByIssue && !layout.locked ? <aside className="space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-5">
          <div className="flex items-center gap-2"><Lock className="size-5 text-primary" /><h2 className="font-semibold">Design protected</h2></div>
          <p className="text-sm text-muted-foreground">{issuedCount} certificates are already issued with this design, so it is protected from accidental changes.</p>
          <Button variant="outline" disabled={busy} onClick={allowChange}><LockOpen />Change it anyway</Button>
          {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
        </aside> : locked ? <aside className="space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-5">
          <div className="flex items-center gap-2"><Lock className="size-5 text-primary" /><h2 className="font-semibold">Design locked</h2></div>
          <p className="text-sm text-muted-foreground">This is the final design. Certificates will use it exactly as shown. To make changes, unlock it first.</p>
          <Button variant="outline" disabled={busy} onClick={() => void setLock(false)}>{busy ? <LoaderCircle className="animate-spin" /> : <LockOpen />}Unlock design</Button>
          {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
          </aside> : null}
        </section>
        {!locked && <div className="min-w-0 rounded-2xl border bg-card">
          <TabsContent value="content" forceMount className="mt-0 divide-y data-[state=inactive]:hidden">
          <Section title="Certificate details" badge={(layout.certLanguage ?? "en").split("+").map((c) => langInfo(c).native).join(" + ")}><div className="min-w-0 space-y-3">
              <div className="space-y-1.5"><Label htmlFor="tpl-head">Certificate title</Label>
                <Input id="tpl-head" maxLength={80} placeholder="e.g. Certificate of Participation" value={layout.heading ?? ""} onChange={(e) => setLayout((l) => ({ ...l, heading: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="tpl-sub">Subtitle (optional)</Label>
                <Input id="tpl-sub" maxLength={160} placeholder="e.g. {event} · In association with …" value={layout.subtitle ?? ""} onChange={(e) => setLayout((l) => ({ ...l, subtitle: e.target.value }))} /></div>
            <div className="space-y-2"><Label>Certificate language</Label>
              <Select value={layout.certLanguage ?? "en"} onValueChange={setCertLanguage}>
                <SelectTrigger className="h-9" aria-label="Certificate language"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  {certLocalLanguages.flatMap((c) => [
                    <SelectItem key={c} value={c}>{langInfo(c).native}</SelectItem>,
                    <SelectItem key={`${c}+en`} value={`${c}+en`}>{langInfo(c).native} + English</SelectItem>,
                    <SelectItem key={`en+${c}`} value={`en+${c}`}>English + {langInfo(c).native}</SelectItem>,
                  ])}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Title, sentence, date and role lines are written in this language. Your own typed text is never translated.</p>
              <p className="text-xs text-muted-foreground">Only your organization's chosen languages are shown ({orgLanguages.map((c) => langInfo(c).name).join(", ")}). Change them in the event's Settings tab.{orgLanguages.filter((c) => c !== "en" && !PHRASE_LANGUAGES.includes(c)).length ? ` Ready sentences for ${orgLanguages.filter((c) => c !== "en" && !PHRASE_LANGUAGES.includes(c)).map((c) => langInfo(c).name).join(", ")} are coming soon.` : ""}</p>
              {layout.certLanguage !== "en" && layout.certLanguage && <p className="text-xs text-muted-foreground">Names: each person's {langInfo((layout.certLanguage.split("+").find((c) => c !== "en")) ?? "hi").name} name is written automatically when you upload the attendee list. Check and correct names in the People list before printing.</p>}
            </div>
            {event && <div className="space-y-2">
              <p className="text-sm font-semibold">From your event settings — tick what to print</p>
              {([
                ["event", "Event name", event.title],
                ["organization", "Organizer", event.organizationName],
                ["date", "Date", eventDateText(event.startDate, event.endDate, (layout.certLanguage ?? "en").split("+")[0]) || "Not set in event settings"],
                ["venue", "Venue", event.venueName || "Not set in event settings"],
                ...(partners.length ? [["partners", "In association with", partners.map((p) => `${p.name}${p.role ? ` (${p.role})` : ""}`).join(", ")]] : []),
              ] as [keyof CertInclude, string, string][]).map(([k, label, value]) => <label key={k} className="flex cursor-pointer items-center gap-3 border-b py-2.5 text-sm last:border-0">
                <span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{label}</span><b className="break-words font-medium">{value}</b></span>
                <Switch checked={include[k]} onCheckedChange={(on) => setInclude(k, on)} /></label>)}
            </div>}
              <div className="space-y-1.5"><div className="flex items-center justify-between"><Label htmlFor="tpl-sec">Body text (printed under the name)</Label><AiWriter kind="citation" label="AI citation" context={citationContext} eventTitle={event?.title ?? ""} organizationId={event?.organizationId ?? ""} onApply={(r) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: r.text } }))} /></div>
                <Textarea id="tpl-sec" rows={3} value={layout.secondary.text} onChange={(e) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: e.target.value } }))} /></div>
              <p className="text-xs text-muted-foreground">{"{event}"} and {"{organization}"} are replaced automatically.</p>
          </div></Section>
          <Section title="Logos" badge={`${(layout.logos ?? []).length} chosen`}><div className="min-w-0 space-y-3">
            <div className="space-y-2">
              <LogoRow label={`${event?.organizationName ?? "Organization"} (main logo)`} url={orgLogo ? signed[orgLogo] : undefined} checked={!!orgLogo && hasLogo(orgLogo)} disabled={!orgLogo || (!hasLogo(orgLogo) && (layout.logos ?? []).length >= 6)} onToggle={(v) => orgLogo && toggleLogo(orgLogo, event?.organizationName ?? "Organization", v)}
                action={<label className="cursor-pointer text-xs text-primary">{orgLogo ? "Replace" : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const ref = await uploadImage(f, "logo"); if (!ref) return; const r = await saveOrgLogo({ data: { eventId, ref } }); if (!r.ok) return setMsg(r.message); if (orgLogo) toggleLogo(orgLogo, "", false); setOrgLogo(ref); toggleLogo(ref, event?.organizationName ?? "Organization", true); say("Main logo saved for all events of this organization."); }} /></label>} />
              {partners.map((p, i) => <LogoRow key={i} label={`${p.name}${p.role ? ` · ${p.role}` : ""}`} url={p.logoUrl ? signed[p.logoUrl] : undefined} checked={!!p.logoUrl && hasLogo(p.logoUrl)} disabled={!p.logoUrl || (!hasLogo(p.logoUrl) && (layout.logos ?? []).length >= 6)} onToggle={(v) => p.logoUrl && toggleLogo(p.logoUrl, p.name, v)} action={<div className="flex flex-wrap items-center gap-1">
                <label className={`cursor-pointer text-xs text-primary ${busy ? "pointer-events-none opacity-50" : ""}`}>{p.logoUrl ? "Replace" : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void setPartnerLogo(i, f); }} /></label>
                {event && <PartnerLogoLink organizationId={event.organizationId} name={p.name} disabled={busy} onSaved={async (ref, url) => {
                  if (!(await persistPartners(partners.map((x, j) => j === i ? { ...x, logoUrl: ref } : x), "Logo saved to the event and added to this certificate."))) throw new Error("The event could not be updated. Please try again.");
                  setSigned((m) => ({ ...m, [ref]: url }));
                  if (p.logoUrl) toggleLogo(p.logoUrl, p.name, false);
                  toggleLogo(ref, p.name, true);
                }} />}
              </div>} />)}
              {(layout.logos ?? []).filter((l) => l.imageUrl !== orgLogo && !partners.some((p) => p.logoUrl === l.imageUrl)).map((l) => <LogoRow key={l.imageUrl} label={l.label || "Extra logo"} url={signed[l.imageUrl]} checked onToggle={() => toggleLogo(l.imageUrl, "", false)} />)}
              {newPartner ? <div className="space-y-2 rounded-2xl border border-dashed p-3">
                <Input placeholder="Co-host or sponsor name" maxLength={120} value={newPartner.name} onChange={(e) => setNewPartner({ ...newPartner, name: e.target.value })} />
                <Input placeholder="Role, e.g. Co-host or Sponsor" maxLength={80} value={newPartner.role} onChange={(e) => setNewPartner({ ...newPartner, role: e.target.value })} />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-primary"><ImagePlus className="size-4" />{newPartner.file ? `${newPartner.file.name.slice(0, 30)} · change` : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setNewPartner({ name: newPartner.name, role: newPartner.role, file: f }); }} /></label>
                  {event && <PartnerLogoLink organizationId={event.organizationId} name={newPartner.name} disabled={busy} onSaved={(ref, url) => { setSigned((m) => ({ ...m, [ref]: url })); setNewPartner((p) => p ? { ...p, file: null, logoRef: ref, logoUrl: url } : p); }} />}
                  {newPartner.logoUrl && <img src={newPartner.logoUrl} alt="Imported partner logo" width={48} height={48} className="size-12 object-contain" />}
                </div>
                <div className="flex gap-2"><Button size="sm" className="flex-1" disabled={busy || !newPartner.name.trim()} onClick={() => void addPartner()}>{busy ? <LoaderCircle className="animate-spin" /> : <Plus />}Add</Button><Button size="sm" variant="ghost" onClick={() => setNewPartner(null)}>Cancel</Button></div>
              </div> : <Button size="sm" variant="outline" className="w-full" disabled={partners.length >= 8} onClick={() => setNewPartner({ name: "", role: "Co-host", file: null })}><Plus />Add co-host</Button>}
              <label className={`flex cursor-pointer items-center gap-2 text-xs text-primary ${(layout.logos ?? []).length >= 6 ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="size-4" />Add a logo only for this certificate<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const ref = await uploadImage(f, "logo"); if (ref) toggleLogo(ref, f.name.replace(/\.[^.]+$/, "").slice(0, 60), true); }} /></label>
              <p className="text-xs text-muted-foreground">{partners.length ? "Co-hosts and sponsors come from the event's Settings." : "No co-hosts or sponsors are saved for this event yet."} One added here is saved there too. Up to 6 logos.</p>
            </div>
          </div></Section>
          <Section title="Signatures" badge={`${layout.signatures.length} of 3`}><div className="min-w-0 space-y-2">
              {library.map((g) => <SigRow key={g.id} name={g.name} title={g.title} url={g.imageUrl ? signed[g.imageUrl] : undefined} checked={isPicked(g)} disabled={!isPicked(g) && layout.signatures.length >= 3} onToggle={(v) => togglePick(g, v)} />)}
              {layout.signatures.filter((s) => !library.some((g) => sigKey(g) === sigKey(s))).map((s) => <SigRow key={s.name} name={s.name} title={s.title} note="Only on this certificate" url={s.imageUrl ? signed[s.imageUrl] : undefined} checked onToggle={() => setLayout((l) => ({ ...l, signatures: l.signatures.filter((x) => sigKey(x) !== sigKey(s)) }))} />)}
              {library.length === 0 && layout.signatures.length === 0 && <p className="text-sm text-muted-foreground">No signatures saved yet.</p>}
              {newSig ? <div className="space-y-2 rounded-2xl border border-dashed p-3">
                <Input placeholder="Name" maxLength={80} value={newSig.name} onChange={(e) => setNewSig({ ...newSig, name: e.target.value })} />
                <Input placeholder="Designation, e.g. Director" maxLength={80} value={newSig.title} onChange={(e) => setNewSig({ ...newSig, title: e.target.value })} />
                <label className="flex cursor-pointer items-center gap-2 text-xs text-primary"><ImagePlus className="size-4" />{newSig.file ? "Picture ready · change" : "Add signature picture (optional)"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPendingSig(f); }} /></label>
                {(newSig.file || newSig.title.trim() || newSig.name.trim()) && <p role="status" className={`text-xs ${newSig.name.trim() ? "text-muted-foreground" : "text-destructive"}`}>{newSig.name.trim() ? "Not added yet. Press Add to save this signature." : "Not added yet. Type the name, then press Add."}</p>}
                <div className="flex gap-2"><Button size="sm" className="flex-1" disabled={busy || !newSig.name.trim()} onClick={() => void addSignatory()}>{busy ? <LoaderCircle className="animate-spin" /> : <Plus />}Add</Button><Button size="sm" variant="ghost" onClick={() => setNewSig(null)}>Cancel</Button></div>
              </div> : <Button size="sm" variant="outline" className="w-full" disabled={library.length >= 12} onClick={() => setNewSig({ name: "", title: "", file: null })}><Plus />Add signature</Button>}
              <p className="text-xs text-muted-foreground">These are the signatures saved in the event's Settings. Tick up to 3. One added here is saved there too.</p>
          </div></Section>
          <Section title="Special certificates" badge={(layout.smartCitation ?? true) ? "On" : "Off"}><div className="min-w-0 space-y-3">
            <label className="flex cursor-pointer items-center gap-3 text-sm"><span className="min-w-0 flex-1">Change the sentence automatically for presenters, winners, guests and other roles<span className="block text-xs text-muted-foreground">{event && (event.allowPapers || event.hasAwards) ? [event.allowPapers && "Paper or poster title prints for presenters", event.hasAwards && "Prize and position print for winners"].filter(Boolean).join(" · ") + ". " : ""}Others get the normal sentence.</span></span><Switch checked={layout.smartCitation ?? true} onCheckedChange={(on) => setLayout((l) => ({ ...l, smartCitation: on }))} /></label>
            <label className="flex cursor-pointer items-center gap-3 text-sm"><span className="min-w-0 flex-1">Include available personal details<span className="block text-xs text-muted-foreground">Father / guardian, organization / school and designation / class. Blank fields stay hidden. Included details appear on the certificate and its public verification copy.</span></span><Switch checked={layout.personalDetails === true} onCheckedChange={(on) => setLayout((l) => ({ ...l, personalDetails: on }))} /></label>
            {tplQuery.data?.groupsEnabled && <div className="flex flex-wrap items-center gap-3 text-sm"><span className="min-w-0 flex-1">Group on certificate<span className="block text-xs text-muted-foreground">Prints under the name. People without a group get the normal certificate.</span></span>
              <Select value={layout.groupDisplay ?? "off"} onValueChange={(v) => setLayout((l) => ({ ...l, groupDisplay: v as NonNullable<TemplateLayout["groupDisplay"]> }))}><SelectTrigger aria-label="Group on certificate" className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="off">Do not show</SelectItem><SelectItem value="name">Group name</SelectItem><SelectItem value="name_role">Name and role</SelectItem></SelectContent></Select></div>}
          </div></Section>
          </TabsContent>
          <TabsContent value="design" forceMount className="mt-0 divide-y data-[state=inactive]:hidden">
            <div className="p-5 md:p-6">
            <div><h3 className="mb-4 font-semibold">Page direction</h3><div className="flex gap-2">{(["landscape", "portrait"] as const).map((o) => <Button key={o} size="sm" variant={orientation === o ? "default" : "outline"} onClick={() => turnPage(o)}>{o === "landscape" ? "Wide" : "Tall"}</Button>)}</div></div>
            </div>
          <Section title="Background" badge={!background ? "Standard" : background.startsWith(PRESET_PREFIX) ? PRESET_THEMES.find((t) => PRESET_PREFIX + t.id === background)?.label ?? "Ready" : "Own picture"}><div className="min-w-0 space-y-3">
            <Tabs defaultValue={background && !background.startsWith(PRESET_PREFIX) ? "upload" : "preset"}>
              <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="preset">Ready</TabsTrigger><TabsTrigger value="upload">Upload</TabsTrigger><TabsTrigger value="ai">AI</TabsTrigger></TabsList>
              <TabsContent value="preset" className="grid grid-cols-2 gap-2">
                {PRESET_THEMES.map((p) => { const on = background === PRESET_PREFIX + p.id; return <button key={p.id} type="button" onClick={() => applyPreset(p.id)} title={p.description}
                  className={`rounded-md border p-2 text-left text-xs transition ${on ? "border-primary ring-2 ring-primary" : "hover:border-primary/60"}`}>
                  <span className="mb-1.5 block h-12 rounded-sm border-4" style={{ background: `linear-gradient(135deg, ${p.paper[0]}, ${p.paper[1]})`, borderColor: p.frame, boxShadow: `inset 0 0 0 2px ${p.accent}` }} />
                  <span className="font-semibold">{p.label}</span></button>; })}
                <p className="col-span-2 text-xs text-muted-foreground">Free and print-sharp. Also sets matching colours and fonts.</p>
              </TabsContent>
              <TabsContent value="upload" className="space-y-2">
                <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed p-6 text-center text-sm"><Upload className="size-6 text-primary" />{background && !background.startsWith(PRESET_PREFIX) ? "Replace picture" : "Upload a blank certificate (without names)"}<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadBackground(f); e.target.value = ""; }} /></label>
                <p className="text-xs text-muted-foreground">PNG, JPG or PDF (first page is used). Best size: 3508 × 2480 px (wide) or 2480 × 3508 (tall), under 3 MB.</p>
                {background && <Button size="sm" variant="ghost" onClick={() => setBackground(null)}>Use the standard background</Button>}
              </TabsContent>
              <TabsContent value="ai">
                <div className="mb-4 space-y-2 rounded-2xl border border-primary/40 bg-primary/5 p-3">
                  <p className="text-sm font-semibold">Design with AI</p>
                  <p className="text-xs text-muted-foreground">AI reads your event, wording, {(layout.logos ?? []).length} logo(s) and {layout.signatures.length} signature(s), then makes a matching border, colours and fonts and arranges everything. You can still change anything.</p>
                  <AiColours value={aiColours} onChange={setAiColours} disabled={aiBusy} />
                  <div className="space-y-1.5"><div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground"><label htmlFor="ai-wish">Instructions for the design (optional)</label><span className="tabular-nums">{aiWish.length} / {MAX_INSTRUCTIONS}</span></div>
                    <Textarea id="ai-wish" rows={2} maxLength={MAX_INSTRUCTIONS} value={aiWish} disabled={aiBusy} onChange={(e) => setAiWish(e.target.value)} placeholder="e.g. simple border with lotus motifs in the corners" /></div>
                  <Button className="w-full" disabled={aiBusy || busy} onClick={() => void designWithAi()}>{aiBusy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{aiBusy ? "Designing… about 30 seconds" : "Design with AI · 5 credits"}</Button>
                  {aiMsg && <p role="status" className="text-sm text-muted-foreground">{aiMsg}</p>}
                </div>
                <AiBackgroundStudio key={eventId} eventId={eventId} orientation={orientation}
                  suggestion={`Elegant certificate border for "${event?.title ?? "an event"}" by ${event?.organizationName ?? "the organizer"}; tasteful colours and ornaments suited to the theme. Keep the centre empty for the name and this line: "${layout.secondary.text.slice(0, 160)}". Leave room at the top for ${(layout.logos ?? []).length || 1} logo(s) and at the bottom for ${layout.signatures.length || 1} signature(s). No text in the image.`}
                  onDone={(ref, url) => { setSigned((m) => ({ ...m, [ref]: url })); putPicture(ref); }} />
              </TabsContent>
            </Tabs>
            {ownPicture && (layout.backgroundFit ? <PictureFitControls value={layout.backgroundFit} onChange={(v) => setLayout((l) => ({ ...l, backgroundFit: v }))} />
              : <div className="flex flex-wrap items-center gap-2 rounded-2xl border p-3 text-sm"><p className="min-w-0 flex-1 text-muted-foreground">This picture is stretched to fit the page.</p><Button size="sm" variant="outline" onClick={() => setLayout((l) => ({ ...l, backgroundFit: CENTRED }))}>Crop to fit instead</Button></div>)}
            {ownPicture && pictureSize && pictureTooSmall(pictureSize, orientation === "portrait" ? 1240 / 1754 : 1754 / 1240, orientation === "portrait" ? 780 : 1100, layout.backgroundFit) && <p role="status" className="text-xs font-medium text-destructive">This picture is small ({pictureSize.width} × {pictureSize.height} px), so it may look blurry when printed. Use a bigger picture{layout.backgroundFit && layout.backgroundFit.zoom > 1 ? " or zoom out" : ""}.</p>}
          </div></Section>
          </TabsContent>
          {eventId && <div className="border-t p-5 md:px-6"><QuotaNote eventId={eventId} aiOnly /></div>}
        </div>}
      </div>
      </Tabs>
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Preview</DialogTitle><DialogDescription>{realPick ? realPick.name : "Sample name (Aarav Sharma)"}</DialogDescription></DialogHeader>
          <CertificateRenderer preview template={previewTemplate} participant={sample} />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="mr-auto"><SampleDownload template={previewTemplate} participant={sample} /></div>
            <Button variant="outline" onClick={() => setShowPreview(false)}>Close</Button>
            {!locked && <Button disabled={busy} onClick={() => { setShowPreview(false); void onSave(); }}><Save />Save design</Button>}
          </div>
        </DialogContent>
      </Dialog>
    </>}
    <SignatureCleaner file={pendingSig} onCancel={() => setPendingSig(null)} onDone={(f) => { setPendingSig(null); setNewSig((n) => (n ? { ...n, file: f } : n)); }} />
  </main>;
}

/** Sits in the page (the top bar on a phone, above the preview on a laptop), so it never covers a control. */
function DesignerMessage({ text, onClose, className }: { text: string; onClose: () => void; className: string }) {
  return <div className={`flex animate-in items-start gap-3 rounded-2xl bg-frame px-4 py-3 text-sm text-frame-foreground fade-in ${className}`}>
    <p role="status" className="min-w-0 flex-1 leading-6">{text}</p>
    <button type="button" aria-label="Close message" onClick={onClose} className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-frame-foreground/15"><X className="size-4" /></button>
  </div>;
}

/** One block of the settings panel: title on the left, a short status on the right, always open. */
function Section({ title, badge, children }: { title: string; badge?: string | undefined; children: React.ReactNode }) {
  return <section className="p-5 md:p-6"><div className="mb-4 flex items-center gap-2"><h3 className="mr-auto font-semibold">{title}</h3>{badge && <span className="max-w-[50%] truncate rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">{badge}</span>}</div>{children}</section>;
}

function SigRow({ name, title, note, url, checked, disabled, onToggle }: { name: string; title: string; note?: string; url?: string | undefined; checked: boolean; disabled?: boolean; onToggle: (v: boolean) => void }) {
  return <label className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm">
    <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onToggle(e.target.checked)} />
    {url ? <img src={url} alt="" className="h-8 w-16 shrink-0 object-contain" /> : <span className="w-16 shrink-0 text-[10px] text-muted-foreground">No picture</span>}
    <span className="min-w-0 flex-1"><b className="block break-words">{name}</b>{title && <span className="block break-words text-xs text-muted-foreground">{title}</span>}{note && <span className="block text-[11px] text-primary">{note}</span>}</span>
  </label>;
}

function LogoRow({ label, url, checked, disabled, onToggle, action }: { label: string; url?: string | undefined; checked: boolean; disabled?: boolean; onToggle: (v: boolean) => void; action?: React.ReactNode }) {
  return <div className="flex items-center gap-2 rounded-md border p-2">
    <input type="checkbox" className="size-4 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onToggle(e.target.checked)} aria-label={`Show ${label}`} />
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded border bg-background">{url ? <img src={url} alt="" className="size-full object-contain" /> : <ImagePlus className="size-4 text-muted-foreground" />}</span>
    <span className="min-w-0 flex-1 truncate text-sm">{label}</span>{action}
  </div>;
}

/** Free test copy with a SAMPLE watermark, so organizers can print-check before issuing. */
function SampleDownload({ template, participant }: { template: Parameters<typeof CertificateRenderer>[0]["template"]; participant: Parameters<typeof CertificateRenderer>[0]["participant"] }) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const { drawCertificate } = await import("@/components/CertificateRenderer");
      const c = document.createElement("canvas"); await drawCertificate(c, participant, template);
      const { jsPDF } = await import("jspdf"); const portrait = template?.orientation === "portrait";
      const doc = new jsPDF({ orientation: portrait ? "portrait" : "landscape", unit: "mm", format: "a4" });
      doc.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, portrait ? 210 : 297, portrait ? 297 : 210);
      doc.save(`Sample_certificate_${participant.nameEnglish.replace(/\W+/g, "_")}.pdf`);
    } finally { setBusy(false); }
  }
  return <Button size="sm" variant="outline" disabled={busy} onClick={() => void run()}>{busy ? <LoaderCircle className="animate-spin" /> : <Upload className="rotate-180" />}Sample PDF</Button>;
}
