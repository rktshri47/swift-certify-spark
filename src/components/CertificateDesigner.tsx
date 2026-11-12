import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { AlignCenter, Check, ChevronLeft, ChevronRight, Copy, ImagePlus, LoaderCircle, Lock, LockOpen, Plus, Save, Trash2, Upload, Wand2 } from "lucide-react";
import { CertificateDragLayer, type DragItem } from "@/components/CertificateDragLayer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CertificateRenderer } from "@/components/CertificateRenderer";
import { AiWriter } from "@/components/AiWriter";
import { SignatureCleaner } from "@/components/SignatureCleaner";
import { AiBackgroundStudio } from "@/components/AiBackgroundStudio";
import { aiCertificateBackground, aiCompleteCertificate } from "@/lib/template.functions";
import { PARTICIPANT_ROLES } from "@/lib/participant-roles";
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { getStaffEvents } from "@/lib/staff-data.functions";
import { langInfo } from "@/lib/languages";
import { PHRASE_LANGUAGES } from "@/lib/certificate-phrases";
import { copyEventTemplate, getEventTemplate, saveEventTemplate, saveOrgSignatories, setOrganizationLogo, uploadTemplateImage, type Signatory } from "@/lib/template.functions";
import { defaultLayout, FONT_CHOICES, PRESET_PREFIX, PRESET_THEMES, type FontKey, type LogoItem, type RoleDesign, type TemplateLayout } from "@/lib/certificate-template";
import { buildCertificateText, DEFAULT_INCLUDE, eventDateText, type CertInclude } from "@/lib/certificate-content";

function FontPick({ value, onChange, label }: { value: FontKey; onChange: (f: FontKey) => void; label: string }) {
  return <Select value={value} onValueChange={(v) => onChange(v as FontKey)}>
    <SelectTrigger className="h-9 flex-1" aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent>{(Object.keys(FONT_CHOICES) as FontKey[]).map((f) => <SelectItem key={f} value={f}><span style={{ fontFamily: FONT_CHOICES[f].stack }}>{FONT_CHOICES[f].label}</span></SelectItem>)}</SelectContent>
  </Select>;
}

type Target = string; // "name" | "secondary" | "qr" | `sig${n}` | `logo${n}`
const STEPS = ["Content & logos", "Design, edit & save"] as const;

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
  const copyFrom = useServerFn(copyEventTemplate);
  const saveOrgLogo = useServerFn(setOrganizationLogo);
  const saveLibrary = useServerFn(saveOrgSignatories);
  const [library, setLibrary] = useState<Signatory[]>([]);
  const [autoFilled, setAutoFilled] = useState("");
  const eventsQuery = useQuery({ queryKey: ["staff-events"], queryFn: () => fetchEvents() });
  const events = eventsQuery.data ?? [];
  const [eventId, setEventId] = useState(initialId ?? "");
  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);
  // Never refetch in the background: a refetch would overwrite unsaved fonts, colours and positions.
  const tplQuery = useQuery({ queryKey: ["template", eventId], queryFn: () => fetchTemplate({ data: { eventId } }), enabled: !!eventId, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });

  const [step, setStep] = useState(0);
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
  const [msg, setMsg] = useState("");
  const [pendingSig, setPendingSig] = useState<{ file: File; index: number } | null>(null);
  const [previewRole, setPreviewRole] = useState<string>("participant");
  const [lastUpload, setLastUpload] = useState<File | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const runClean = useServerFn(aiCertificateBackground);

  useEffect(() => {
    const t = tplQuery.data; if (!t) return;
    setId(t.id); setTitle(t.title); setOrientation(t.orientation); setBackground(t.backgroundUrl); setLayout({ ...t.layout, logos: t.layout.logos ?? [] }); setSigned(t.signed); setOrgLogo(t.orgLogo); setLibrary(t.signatories ?? []); setMsg("");
    setStep(t.id ? 1 : 0); setEditing(false);
  }, [tplQuery.data]);

  const event = events.find((e) => e.id === eventId);
  const partners = tplQuery.data?.partners ?? [];
  const orgLanguages = tplQuery.data?.orgLanguages ?? ["en", "hi"];
  // Only the organization's chosen local languages that have ready sentences; keep a saved choice visible.
  const savedLocal = (layout.certLanguage ?? "en").split("+").find((c) => c !== "en");
  const certLocalLanguages = [...new Set([...orgLanguages.filter((c) => c !== "en" && PHRASE_LANGUAGES.includes(c)), ...(savedLocal ? [savedLocal] : [])])];
  const otherDesigns = tplQuery.data?.otherDesigns ?? [];
  const resolve = (v: string | null) => (v && v.startsWith("asset:") ? signed[v] ?? null : v);
  const previewTemplate = useMemo(() => ({
    orientation, backgroundUrl: resolve(background),
    layout: { ...layout, signatures: layout.signatures.map((s) => ({ ...s, imageUrl: resolve(s.imageUrl) })), logos: (layout.logos ?? []).map((l) => ({ ...l, imageUrl: resolve(l.imageUrl) ?? "" })).filter((l) => l.imageUrl),
      roleDesigns: Object.fromEntries(Object.entries(layout.roleDesigns ?? {}).map(([k, d]) => [k, { ...d, backgroundUrl: resolve(d.backgroundUrl) }])) },
  }), [orientation, background, layout, signed]);

  async function uploadImage(file: File, kind: "background" | "signature" | "logo", sigIndex?: number) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setMsg("Use a PNG, JPG or WebP picture."); return null; }
    if (file.size > 3 * 1024 * 1024) { setMsg("Pictures must be under 3 MB."); return null; }
    setBusy(true); setMsg("");
    try {
      const r = await upload({ data: { eventId, kind, contentType: file.type as "image/png", base64: await fileToBase64(file) } });
      if (!r.ok) { setMsg(r.message); return null; }
      setSigned((m) => ({ ...m, [r.ref]: r.url }));
      if (kind === "signature") setLayout((l) => ({ ...l, signatures: l.signatures.map((s, j) => (j === sigIndex ? { ...s, imageUrl: r.ref } : s)) }));
      return r.ref;
    } catch { setMsg("The picture could not be uploaded."); return null; } finally { setBusy(false); }
  }

  async function onSave() {
    setBusy(true); setMsg("");
    try {
      const r = await save({ data: { eventId, id, title, orientation, backgroundUrl: background, layout } });
      if (r.ok) { setId(r.id); setMsg("Design saved. All certificates for this event will now use it."); } else setMsg(r.message);
    } catch { setMsg("The design could not be saved. Check the signature names and try again."); } finally { setBusy(false); }
  }

  const locked = !!layout.locked;
  async function setLock(next: boolean) {
    if (next && !window.confirm("Lock this design as final? No one can change it until it is unlocked.")) return;
    setBusy(true); setMsg("");
    const nextLayout = { ...layout, locked: next };
    try {
      const r = await save({ data: { eventId, id, title, orientation, backgroundUrl: background, layout: nextLayout } });
      if (!r.ok) return setMsg(r.message);
      setId(r.id); setLayout(nextLayout); setEditing(false); setStep(1);
      setMsg(next ? "Design locked. Unlock it whenever you need to change something." : "Design unlocked. You can edit it again.");
    } catch { setMsg("Could not change the lock. Try again."); } finally { setBusy(false); }
  }

  async function onCopy(sourceEventId: string) {
    if (!window.confirm("Replace the current design with a copy of that event's design? Nothing is saved until you click Save.")) return;
    setBusy(true); setMsg("");
    try {
      const r = await copyFrom({ data: { eventId, sourceEventId } });
      if (!r.ok) return setMsg(r.message);
      setSigned((m) => ({ ...m, ...r.signed })); setLayout({ ...r.layout, logos: r.layout.logos ?? [] }); setBackground(r.backgroundUrl); setOrientation(r.orientation);
      setMsg("Design copied. Update the text and logos for this event, then save."); setStep(1);
    } catch { setMsg("The design could not be copied."); } finally { setBusy(false); }
  }

  // PDFs (e.g. Canva "PDF Print") become an image; big exports are shrunk to fit the 3 MB limit instead of being refused.
  async function uploadBackground(file: File, onRef: (ref: string) => void = setBackground) {
    try {
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) { setMsg("Reading PDF…"); const { pdfFirstPageToImage } = await import("@/lib/pdf-to-image"); file = await pdfFirstPageToImage(file); }
      const { fitUnderLimit } = await import("@/lib/photo-shrink"); file = await fitUnderLimit(file);
    } catch { setMsg("Could not read this file. Please export it as PNG or JPG."); return; }
    const ref = await uploadImage(file, "background"); if (!ref) return;
    onRef(ref); setLastUpload(onRef === setBackground ? file : null);
  }

  async function cleanLastUpload() {
    if (!lastUpload) return;
    setCleaning(true); setMsg("");
    try {
      const r = await runClean({ data: { eventId, mode: "clean", orientation, prompt: "", contentType: lastUpload.type as "image/png", base64: await fileToBase64(lastUpload) } });
      if (!r.ok) return setMsg(r.message);
      setSigned((m) => ({ ...m, [r.ref]: r.url })); setBackground(r.ref); setLastUpload(null);
      setMsg(`Old names and signatures removed. ${r.cost} credits used, ${r.balance} left.`);
    } catch { setMsg("The AI tool could not finish. No credits were taken."); } finally { setCleaning(false); }
  }

  function setRoleDesign(role: string, patch: Partial<RoleDesign>) {
    setLayout((l) => {
      const all = { ...(l.roleDesigns ?? {}) };
      const next: RoleDesign = { backgroundUrl: null, ...all[role], ...patch };
      if (!next.backgroundUrl && !next.heading?.trim()) delete all[role]; else all[role] = next;
      return { ...l, roleDesigns: all };
    });
  }
  const runComplete = useServerFn(aiCompleteCertificate);
  const [aiBusy, setAiBusy] = useState(false);
  async function designWithAi() {
    const logos = layout.logos ?? [], sigs = layout.signatures;
    const brief = [
      `Event: ${event?.title ?? ""}`, `Organizer: ${event?.organizationName ?? ""}`,
      partners.length ? `In association with: ${partners.map((p) => `${p.name}${p.role ? ` (${p.role})` : ""}`).join(", ")}` : "",
      `Certificate title: ${layout.heading || "Certificate of Participation"}`, layout.subtitle ? `Subtitle: ${layout.subtitle}` : "",
      `Body text: ${layout.secondary.text}`, `Name printing: ${layout.nameMode} (${layout.nameLanguage})`,
      `Logos: ${logos.length}`, `Signatures: ${sigs.map((s) => `${s.name} – ${s.title}`).join("; ") || "none"}`, `Page: ${orientation}`,
    ].filter(Boolean).join("\n").slice(0, 3000);
    setAiBusy(true); setMsg("");
    try {
      const r = await runComplete({ data: { eventId, orientation, brief, logos: logos.length, signatures: sigs.length } });
      if (!r.ok) return setMsg(r.message);
      setSigned((m) => ({ ...m, [r.ref]: r.url })); setBackground(r.ref);
      const portrait = orientation === "portrait";
      const row = (n: number, y: number, span: number) => Array.from({ length: n }, (_, i) => ({ x: n === 1 ? 0.5 : 0.5 - span / 2 + (span * i) / (n - 1), y }));
      const logoPos = row(logos.length, portrait ? 0.09 : 0.12, logos.length > 3 ? 0.7 : 0.5);
      const sigPos = row(sigs.length, portrait ? 0.84 : 0.82, sigs.length === 3 ? 0.56 : 0.44);
      setLayout((l) => ({ ...l,
        name: { ...l.name, x: 0.5, y: portrait ? 0.47 : 0.5, color: r.ink, font: r.nameFont },
        secondary: { ...l.secondary, x: 0.5, y: portrait ? 0.55 : 0.59, color: r.muted, font: r.bodyFont },
        qr: { ...l.qr, x: portrait ? 0.85 : 0.88, y: portrait ? 0.93 : 0.86 },
        logos: (l.logos ?? []).map((g, i) => ({ ...g, ...logoPos[i]!, size: logos.length > 3 ? 0.08 : 0.1 })),
        signatures: l.signatures.map((g, i) => ({ ...g, ...sigPos[i]! })),
      }));
      setMsg(`Your full certificate is ready. ${r.cost} credits used, ${r.balance} left. Click any item on the certificate to adjust it, then save.`);
    } catch { setMsg("The AI design could not finish. No credits were taken."); } finally { setAiBusy(false); }
  }

  function applyPreset(pid: string) {
    const p = PRESET_THEMES.find((t) => t.id === pid); if (!p) return;
    setBackground(PRESET_PREFIX + pid);
    setLayout((l) => ({ ...l, name: { ...l.name, color: p.ink, font: p.nameFont, y: 0.49 }, secondary: { ...l.secondary, color: p.muted, font: p.bodyFont, y: 0.57 } }));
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
    if (t && !t.id && event && autoFilled !== eventId && orgLogo === t.orgLogo && library === t.signatories) { setAutoFilled(eventId); fillFromEvent(true); }
  });

  const sigKey = (s: { name: string; imageUrl: string | null }) => `${s.name.trim().toLowerCase()}|${s.imageUrl ?? ""}`;
  const isPicked = (g: Signatory) => layout.signatures.some((s) => sigKey(s) === sigKey(g));
  function togglePick(g: Signatory, on: boolean) {
    setLayout((l) => {
      if (!on) return { ...l, signatures: l.signatures.filter((s) => sigKey(s) !== sigKey(g)) };
      if (l.signatures.length >= 3 || l.signatures.some((s) => sigKey(s) === sigKey(g))) return l;
      const next = [...l.signatures, { x: 0.5, y: 0.82, name: g.name, title: g.title, imageUrl: g.imageUrl }];
      return { ...l, signatures: next.map((s, i) => ({ ...s, x: next.length === 1 ? 0.5 : [0.25, 0.5, 0.75][i] ?? 0.5 })) };
    });
  }
  async function persistLibrary(next: Signatory[], note: string) {
    setBusy(true);
    try { const r = await saveLibrary({ data: { eventId, signatories: next } }); if (!r.ok) return setMsg(r.message); setLibrary(next); setMsg(note); }
    catch { setMsg("The signatories could not be saved."); } finally { setBusy(false); }
  }

  const eventInfo = event ? { title: event.title, organizationName: event.organizationName, startDate: event.startDate, endDate: event.endDate, venueName: event.venueName, partnerNames: partners.map((p) => p.name) } : null;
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
      const nameMode: TemplateLayout["nameMode"] = v === "en" ? "english_only" : v.includes("+") ? "bilingual" : "local_only";
      return { ...l, certLanguage: v, nameMode, nameLanguage: first !== "en" ? first : l.nameLanguage,
        ...(t ? { heading: t.heading, subtitle: t.subtitle, secondary: { ...l.secondary, text: t.body } } : {}),
        headingStyle: first !== "en" && l.headingStyle ? { ...l.headingStyle, font: "rozha" } : l.headingStyle };
    });
    setMsg("Title, text and date switched to the chosen language. You can still edit them.");
  }

  function fillFromEvent(silent = false) {
    if (!event || !eventInfo) return;
    setLayout((l) => {
      const sigs = library.length ? library.slice(0, 3).map((g, i, a) => ({ x: a.length === 1 ? 0.5 : [0.25, 0.5, 0.75][i] ?? 0.5, y: 0.82, name: g.name, title: g.title, imageUrl: g.imageUrl }))
        : event.speakers.length ? event.speakers.map((s, i, a) => ({
        x: a.length === 1 ? 0.3 : [0.25, 0.5, 0.75][i] ?? 0.5, y: 0.82, name: s.name, title: s.role, imageUrl: l.signatures[i]?.imageUrl ?? null,
      })) : l.signatures;
      const inc = l.include ?? DEFAULT_INCLUDE;
      const t = buildCertificateText(eventInfo, inc, l.certLanguage);
      return { ...l, include: inc, smartCitation: true, heading: t.heading, subtitle: t.subtitle, secondary: { ...l.secondary, text: t.body }, signatures: sigs };
    });
    if (orgLogo && !hasLogo(orgLogo)) toggleLogo(orgLogo, event.organizationName, true);
    partners.filter((p) => p.logoUrl).forEach((p) => { if (!hasLogo(p.logoUrl!)) toggleLogo(p.logoUrl!, p.name, true); });
    setMsg(silent ? "We filled this in from your event details. Untick anything you don't want, then continue." : "Filled text, signatures and logos from the event. Check them, then continue.");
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
    ...layout.signatures.map((s, i) => ({ key: `sig${i}`, label: s.name || `Signature ${i + 1}`, x: s.x, y: s.y + 0.012, w: 300 * 2 / PW, h: 230 * 2 / PH, anchor: "center" as const })),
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

  const sample = { certificateId: "CGM-2026-SAMPLE", nameEnglish: "Aarav Sharma", nameLocal: "आरव शर्मा", eventTitle: event?.title ?? "Event", organizationName: event?.organizationName ?? "Organization", hash: "0".repeat(64),
    role: previewRole, roleDetail: previewRole === "winner" ? "1st Prize in Debate" : previewRole === "presenter" ? "AI in Rural Healthcare" : null };
  const selectedLabel = dragItems.find((d) => d.key === target)?.label ?? "";

  return <main className={embedded ? "" : "mx-auto max-w-7xl p-4 pb-24 md:p-8"}>
    {embedded ? <p className="text-sm text-muted-foreground">Design this event's certificate in two steps, then save.</p> : <div className="flex flex-wrap items-end gap-3">
      <div className="mr-auto"><h1 className="font-display text-3xl">Certificate design</h1>
        <p className="mt-1 text-sm text-muted-foreground">Each event has its own design. Follow the two steps, then save.</p></div>
      {events.length ? <div className="w-full sm:w-72"><StaffEventSelect events={events} value={eventId} onValueChange={(v) => { setEventId(v); setStep(0); }} /></div> : <p className="text-sm text-muted-foreground">{eventsQuery.isLoading ? "Loading events…" : "No events are assigned to you."}</p>}
    </div>}
    {tplQuery.isError && <p className="mt-4 text-sm text-destructive">You cannot manage certificates for this event.</p>}
    {eventId && tplQuery.isLoading && <div className="grid min-h-64 place-items-center"><LoaderCircle className="animate-spin text-primary" /></div>}
    {eventId && tplQuery.data && <>
      <ol className="mt-6 grid grid-cols-2 gap-2" aria-label="Steps">
        {STEPS.map((label, i) => <li key={label}><button type="button" disabled={locked} onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined}
          className={`flex w-full items-center gap-2 rounded-md border p-2 text-left text-sm transition md:p-3 ${step === i ? "border-primary bg-primary/10 font-semibold" : "hover:border-primary/50"}`}>
          <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs ${step > i ? "bg-primary text-primary-foreground" : step === i ? "border-2 border-primary" : "border"}`}>{step > i ? <Check className="size-4" /> : i + 1}</span>
          <span className="hidden sm:inline">{label}</span></button></li>)}
      </ol>
      <div className={step === 0 ? "mx-auto mt-4 max-w-3xl" : "mt-4 grid gap-6 lg:grid-cols-[1fr_380px]"}>
        {step > 0 && <section className="space-y-2 lg:sticky lg:top-4 lg:self-start">
          <div className="relative">
            <CertificateRenderer preview template={previewTemplate} participant={sample} />
            {step === 1 && !locked && <CertificateDragLayer items={dragItems} selected={editing ? target : ""} onSelect={(k) => { setTarget(k as Target); setEditing(true); }} onMove={(...a: Parameters<typeof moveItem>) => { setEditing(true); moveItem(...a); }} onDeselect={() => setEditing(false)} />}
          </div>
          <p className="text-xs text-muted-foreground">Click any text, logo or signature on the certificate to change its size, font or colour. Drag to move it. Click an empty spot (or press Esc) to go back to design choices.</p>
        </section>}

        {locked ? <aside className="space-y-4 rounded-md border border-primary/40 bg-primary/5 p-5">
          <div className="flex items-center gap-2"><Lock className="size-5 text-primary" /><h2 className="font-semibold">Design locked</h2></div>
          <p className="text-sm text-muted-foreground">This is the final design. Certificates will use it exactly as shown. To make changes, unlock it first.</p>
          <Button variant="outline" disabled={busy} onClick={() => void setLock(false)}>{busy ? <LoaderCircle className="animate-spin" /> : <LockOpen />}Unlock design</Button>
          {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
        </aside> : <aside className="space-y-5 rounded-md border bg-card p-5">
          {step === 1 && !editing && <>
            <div><h2 className="font-semibold">2. Choose the design</h2><p className="text-xs text-muted-foreground">Pick a ready design, upload your own blank certificate (e.g. from Canva), or create one with AI.</p></div>
            {otherDesigns.length > 0 && <div className="space-y-1.5"><Label>Start from another event's design</Label>
              <Select value="" onValueChange={(v) => void onCopy(v)}><SelectTrigger><Copy className="size-4" /><SelectValue placeholder="Copy a design…" /></SelectTrigger>
                <SelectContent>{otherDesigns.map((d) => <SelectItem key={d.eventId} value={d.eventId}>{d.eventTitle}</SelectItem>)}</SelectContent></Select></div>}
            <div className="space-y-2"><Label>Page direction</Label><div className="flex gap-2">{(["landscape", "portrait"] as const).map((o) => <Button key={o} size="sm" variant={orientation === o ? "default" : "outline"} onClick={() => setOrientation(o)}>{o === "landscape" ? "Wide" : "Tall"}</Button>)}</div></div>
            <Tabs defaultValue={background && !background.startsWith(PRESET_PREFIX) ? "upload" : "preset"}>
              <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="preset">Ready</TabsTrigger><TabsTrigger value="upload">Upload</TabsTrigger><TabsTrigger value="ai">AI studio</TabsTrigger></TabsList>
              <TabsContent value="preset" className="grid grid-cols-2 gap-2">
                {PRESET_THEMES.map((p) => { const on = background === PRESET_PREFIX + p.id; return <button key={p.id} type="button" onClick={() => applyPreset(p.id)} title={p.description}
                  className={`rounded-md border p-2 text-left text-xs transition ${on ? "border-primary ring-2 ring-primary" : "hover:border-primary/60"}`}>
                  <span className="mb-1.5 block h-12 rounded-sm border-4" style={{ background: `linear-gradient(135deg, ${p.paper[0]}, ${p.paper[1]})`, borderColor: p.frame, boxShadow: `inset 0 0 0 2px ${p.accent}` }} />
                  <span className="font-semibold">{p.label}</span></button>; })}
                <p className="col-span-2 text-xs text-muted-foreground">Free and print-sharp. Also sets matching colours and fonts.</p>
              </TabsContent>
              <TabsContent value="upload" className="space-y-2">
                <label className="flex cursor-pointer flex-col items-center gap-2 rounded-md border border-dashed p-6 text-center text-sm"><Upload className="size-6 text-primary" />{background && !background.startsWith(PRESET_PREFIX) ? "Replace picture" : "Upload a blank certificate (without names)"}<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadBackground(f); e.target.value = ""; }} /></label>
                <p className="text-xs text-muted-foreground">PNG, JPG or PDF (first page is used). Large files are shrunk automatically.</p>
                {lastUpload && <Button size="sm" variant="secondary" className="w-full" disabled={cleaning} onClick={() => void cleanLastUpload()}>{cleaning ? <LoaderCircle className="animate-spin" /> : <Wand2 />}{cleaning ? "Cleaning… (about 20 seconds)" : "Old names or signatures on it? Clean with AI · 5 credits"}</Button>}
                <details className="rounded-md border p-2 text-xs text-muted-foreground"><summary className="cursor-pointer font-semibold text-foreground">Made it in Canva?</summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-4"><li>Use an A4 design and delete the sample name, date and signatures (or leave them and use AI clean).</li><li>Share → Download → choose <b>PNG</b> or <b>PDF Print</b>.</li><li>Upload the file here. We place names, QR code and signatures on top.</li></ol></details>
                {background && <Button size="sm" variant="ghost" onClick={() => setBackground(null)}>Use the standard background</Button>}
              </TabsContent>
              <TabsContent value="ai" className="space-y-4">
                <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3"><p className="text-sm font-semibold">Design it for me</p>
                  <p className="text-xs text-muted-foreground">AI reads your event, title, logos and signatures, paints a matching background and picks colours and fonts.</p>
                  <Button className="w-full" disabled={aiBusy} onClick={() => void designWithAi()}>{aiBusy ? <LoaderCircle className="animate-spin" /> : <Wand2 />}{aiBusy ? "Designing… (about 30 seconds)" : "Design the whole certificate · 5 credits"}</Button></div>
                <AiBackgroundStudio key={eventId} eventId={eventId} orientation={orientation}
                  suggestion={`Elegant certificate border for "${event?.title ?? "an event"}" by ${event?.organizationName ?? "the organizer"}; tasteful colours and ornaments suited to the theme. Keep the centre empty for the name and this line: "${layout.secondary.text.slice(0, 160)}". Leave room at the top for ${(layout.logos ?? []).length || 1} logo(s) and at the bottom for ${layout.signatures.length || 1} signature(s). No text in the image.`}
                  onDone={(ref, url) => { setSigned((m) => ({ ...m, [ref]: url })); setBackground(ref); }} />
              </TabsContent>
            </Tabs>
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-semibold">Different look per role</p>
              <p className="text-xs text-muted-foreground">Optional. Give winners, speakers or guests their own design and title. Everyone else gets the main design.</p>
              <Select value={previewRole} onValueChange={setPreviewRole}><SelectTrigger className="h-9" aria-label="Preview as role"><SelectValue /></SelectTrigger>
                <SelectContent>{PARTICIPANT_ROLES.map((r) => <SelectItem key={r.id} value={r.id}>{r.id === "participant" ? "Participant (main design)" : `${r.label}${layout.roleDesigns?.[r.id] ? " · own design" : ""}`}</SelectItem>)}</SelectContent></Select>
              {previewRole !== "participant" && (() => { const d = layout.roleDesigns?.[previewRole]; const bg = d?.backgroundUrl ?? null; return <>
                <div className="grid grid-cols-4 gap-1.5">
                  <button type="button" onClick={() => setRoleDesign(previewRole, { backgroundUrl: null })} className={`rounded-md border p-1.5 text-[10px] ${!bg ? "border-primary ring-2 ring-primary" : "hover:border-primary/60"}`}>Same as main</button>
                  {PRESET_THEMES.map((p) => <button key={p.id} type="button" title={p.label} aria-label={p.label} onClick={() => setRoleDesign(previewRole, { backgroundUrl: PRESET_PREFIX + p.id })}
                    className={`h-10 rounded-sm border-4 ${bg === PRESET_PREFIX + p.id ? "ring-2 ring-primary ring-offset-1" : ""}`} style={{ background: `linear-gradient(135deg, ${p.paper[0]}, ${p.paper[1]})`, borderColor: p.frame }} />)}
                </div>
                <label className={`flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-2 text-xs ${bg && !bg.startsWith(PRESET_PREFIX) ? "border-primary" : ""}`}><Upload className="size-4" />{bg && !bg.startsWith(PRESET_PREFIX) ? "Own picture uploaded · replace" : "Upload a design for this role"}
                  <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; const role = previewRole; if (f) void uploadBackground(f, (ref) => setRoleDesign(role, { backgroundUrl: ref })); }} /></label>
                <div className="space-y-1.5"><Label htmlFor="role-head">Title for this role</Label>
                  <Input id="role-head" maxLength={80} placeholder={layout.heading || "Same title as the main design"} value={d?.heading ?? ""} onChange={(e) => setRoleDesign(previewRole, { heading: e.target.value })} /></div>
              </>; })()}
            </div>
          </>}

          {step === 0 && <>
            <div><h2 className="font-semibold">1. Content, logos and signatures</h2><p className="text-xs text-muted-foreground">Fill everything from the event in one click, then adjust.</p></div>
            {event && <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3">
              <p className="text-sm font-semibold">From your event settings — tick what to print</p>
              <p className="text-xs text-muted-foreground">One common certificate for everyone. Nothing to type.</p>
              {([
                ["event", "Event name", event.title],
                ["organization", "Organizer", event.organizationName],
                ["date", "Date", eventDateText(event.startDate, event.endDate, (layout.certLanguage ?? "en").split("+")[0]) || "Not set in event settings"],
                ["venue", "Venue", event.venueName || "Not set in event settings"],
                ...(partners.length ? [["partners", "In association with", partners.map((p) => `${p.name}${p.role ? ` (${p.role})` : ""}`).join(", ")]] : []),
              ] as [keyof CertInclude, string, string][]).map(([k, label, value]) => <label key={k} className="flex items-start gap-2 rounded-md border bg-card p-2 text-sm">
                <input type="checkbox" className="mt-1" checked={include[k]} onChange={(e) => setInclude(k, e.target.checked)} />
                <span className="min-w-0"><span className="block text-xs text-muted-foreground">{label}</span><b className="break-words">{value}</b></span></label>)}
              {(event.allowPapers || event.hasAwards) && <label className="flex items-start gap-2 rounded-md border bg-card p-2 text-sm">
                <input type="checkbox" className="mt-1" checked={layout.smartCitation ?? true} onChange={(e) => setLayout((l) => ({ ...l, smartCitation: e.target.checked }))} />
                <span><span className="block text-xs text-muted-foreground">Special certificates (on in event settings)</span><b>{[event.allowPapers && "Print paper / poster title for presenters", event.hasAwards && "Print prize and position for winners"].filter(Boolean).join(" · ")}</b>
                  <span className="block text-xs text-muted-foreground">Others get the normal sentence above.</span></span></label>}
              <Button size="sm" variant="outline" className="w-full" onClick={() => fillFromEvent()}><Wand2 />Reset from event details</Button>
            </div>}
            <div className="space-y-2 rounded-md border p-3"><p className="text-sm font-semibold">Certificate language</p>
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
            <div className="space-y-3 rounded-md border p-3"><p className="text-sm font-semibold">Title and text</p>
              <div className="space-y-1.5"><Label htmlFor="tpl-head">Certificate title</Label>
                <Input id="tpl-head" maxLength={80} placeholder="e.g. Certificate of Participation" value={layout.heading ?? ""} onChange={(e) => setLayout((l) => ({ ...l, heading: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label htmlFor="tpl-sub">Subtitle (optional)</Label>
                <Input id="tpl-sub" maxLength={160} placeholder="e.g. {event} · In association with …" value={layout.subtitle ?? ""} onChange={(e) => setLayout((l) => ({ ...l, subtitle: e.target.value }))} /></div>
              <div className="space-y-1.5"><div className="flex items-center justify-between"><Label htmlFor="tpl-sec">Body text (printed under the name)</Label><AiWriter kind="citation" label="AI citation" eventTitle={event?.title ?? ""} organizationId={event?.organizationId ?? ""} onApply={(r) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: r.text } }))} /></div>
                <Textarea id="tpl-sec" rows={3} value={layout.secondary.text} onChange={(e) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: e.target.value } }))} /></div>
              <p className="text-xs text-muted-foreground">{"{event}"} and {"{organization}"} are replaced automatically.</p></div>

            <div className="space-y-2"><Label>Logos on the certificate</Label>
              <LogoRow label={`${event?.organizationName ?? "Organization"} (main logo)`} url={orgLogo ? signed[orgLogo] : undefined} checked={!!orgLogo && hasLogo(orgLogo)} disabled={!orgLogo || (!hasLogo(orgLogo) && (layout.logos ?? []).length >= 6)} onToggle={(v) => orgLogo && toggleLogo(orgLogo, event?.organizationName ?? "Organization", v)}
                action={<label className="cursor-pointer text-xs text-primary">{orgLogo ? "Replace" : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const ref = await uploadImage(f, "logo"); if (!ref) return; const r = await saveOrgLogo({ data: { eventId, ref } }); if (!r.ok) return setMsg(r.message); if (orgLogo) toggleLogo(orgLogo, "", false); setOrgLogo(ref); toggleLogo(ref, event?.organizationName ?? "Organization", true); setMsg("Main logo saved for all events of this organization."); }} /></label>} />
              {partners.map((p, i) => <LogoRow key={i} label={`${p.name}${p.role ? ` · ${p.role}` : ""}`} url={p.logoUrl ? signed[p.logoUrl] : undefined} checked={!!p.logoUrl && hasLogo(p.logoUrl)} disabled={!p.logoUrl || (!hasLogo(p.logoUrl) && (layout.logos ?? []).length >= 6)} onToggle={(v) => p.logoUrl && toggleLogo(p.logoUrl, p.name, v)} action={!p.logoUrl ? <span className="text-xs text-muted-foreground">No logo</span> : null} />)}
              {(layout.logos ?? []).filter((l) => l.imageUrl !== orgLogo && !partners.some((p) => p.logoUrl === l.imageUrl)).map((l) => <LogoRow key={l.imageUrl} label={l.label || "Extra logo"} url={signed[l.imageUrl]} checked onToggle={() => toggleLogo(l.imageUrl, "", false)} />)}
              <label className={`flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-2 text-xs ${(layout.logos ?? []).length >= 6 ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="size-4" />Add another logo for this certificate<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const ref = await uploadImage(f, "logo"); if (ref) toggleLogo(ref, f.name.replace(/\.[^.]+$/, "").slice(0, 60), true); }} /></label>
              <p className="text-xs text-muted-foreground">Add co-hosts and sponsors with their logos on the Events page — they appear here automatically. PNG with a clear background looks best. Up to 6 logos.</p>
            </div>

            <div className="space-y-2"><Label>Signatures (up to 3)</Label>
              {library.length === 0 ? <p className="text-xs text-muted-foreground">No signatures saved yet. Add them in the event's Settings tab, under "Signatures for certificates".</p>
                : library.map((g) => <label key={g.id} className="flex cursor-pointer items-center gap-2 rounded-md border bg-card p-2 text-sm">
                  <input type="checkbox" className="size-4 accent-primary" checked={isPicked(g)} disabled={!isPicked(g) && layout.signatures.length >= 3} onChange={(e) => togglePick(g, e.target.checked)} />
                  {g.imageUrl && signed[g.imageUrl] ? <img src={signed[g.imageUrl]} alt="" className="h-8 w-16 object-contain" /> : <span className="w-16 text-[10px] text-muted-foreground">No signature</span>}
                  <span className="min-w-0 flex-1 truncate"><b>{g.name}</b>{g.title ? ` · ${g.title}` : ""}</span>
                </label>)}
              {library.length > 0 && <p className="text-xs text-muted-foreground">To add a new name, go to the event's Settings tab.</p>}
            </div>
          </>}

          {step === 1 && editing && <>
            <Button size="sm" variant="outline" onClick={() => setEditing(false)}><ChevronLeft />Back to design choices</Button>
            <div className="space-y-3 rounded-md bg-muted/50 p-3">
              <div className="flex items-center justify-between gap-1"><p className="mr-auto text-sm font-semibold">{selectedLabel}</p><Button size="sm" variant="ghost" onClick={centerSelected}><AlignCenter />Center</Button><Button size="icon" variant="ghost" className="size-8" aria-label="Close" onClick={() => setEditing(false)}>✕</Button></div>
              {target === "name" && <><Label>Size: {layout.name.size}</Label><Slider min={16} max={120} step={1} value={[layout.name.size]} onValueChange={(v) => setLayout((l) => ({ ...l, name: { ...l.name, size: v[0] ?? 58 } }))} />
                <div className="flex gap-2"><Input type="color" className="h-9 w-16 p-1" value={layout.name.color} onChange={(e) => setLayout((l) => ({ ...l, name: { ...l.name, color: e.target.value } }))} aria-label="Name colour" />
                  <FontPick value={layout.name.font ?? "serif"} onChange={(f) => setLayout((l) => ({ ...l, name: { ...l.name, font: f } }))} label="Name font" /></div>
                </>}
              {(target === "heading" || target === "subtitle") && (() => { const k2 = target === "heading" ? "headingStyle" : "subtitleStyle"; const cur = target === "heading" ? hst : sst;
                const set = (p: Partial<typeof cur>) => setLayout((l) => ({ ...l, [k2]: { ...cur, ...p } }));
                return <><Label>Size: {Math.round(cur.scale * 100)}%</Label><Slider min={0.4} max={1.6} step={0.05} value={[cur.scale]} onValueChange={(v) => set({ scale: v[0] ?? 1 })} />
                  <FontPick value={cur.font ?? (target === "heading" ? layout.name.font ?? "serif" : "serif")} onChange={(f) => set({ font: f })} label={target === "heading" ? "Title font" : "Subtitle font"} />
                  <p className="text-xs text-muted-foreground">Change the wording in step 1.</p></>; })()}
              {target === "secondary" && <><Label>Size: {layout.secondary.size}</Label><Slider min={10} max={60} step={1} value={[layout.secondary.size]} onValueChange={(v) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, size: v[0] ?? 28 } }))} />
                <div className="flex gap-2"><Input type="color" className="h-9 w-16 p-1" value={layout.secondary.color} onChange={(e) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, color: e.target.value } }))} aria-label="Text colour" />
                  <FontPick value={layout.secondary.font ?? "serif"} onChange={(f) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, font: f } }))} label="Text font" /></div>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={layout.smartCitation ?? true} onChange={(e) => setLayout((l) => ({ ...l, smartCitation: e.target.checked }))} />Change this sentence automatically for presenters, winners, guests and other roles</label>
                <p className="text-xs text-muted-foreground">Change the wording in step 1.</p><Button size="sm" variant="ghost" onClick={() => { setTarget("name"); setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: "" } })); }}><Trash2 />Remove this line</Button></>}
              {target === "qr" && <><Label>Size</Label><Slider min={0.05} max={0.3} step={0.005} value={[layout.qr.size]} onValueChange={(v) => setLayout((l) => ({ ...l, qr: { ...l.qr, size: v[0] ?? 0.085 } }))} /><p className="text-xs text-muted-foreground">Scanning it opens the certificate's verification page.</p></>}
              {target.startsWith("logo") && (() => { const i = Number(target.slice(4)); const g = (layout.logos ?? [])[i]; return g ? <><Label>Size</Label><Slider min={0.03} max={0.4} step={0.005} value={[g.size]} onValueChange={(v) => setLogo(i, { size: v[0] ?? 0.1 })} />
                <Button size="sm" variant="ghost" onClick={() => { setTarget("name"); toggleLogo(g.imageUrl, "", false); }}><Trash2 />Remove logo</Button></> : null; })()}
              {target.startsWith("sig") && <p className="text-xs text-muted-foreground">Drag to move. Edit the name, title or signature picture in step 1.</p>}{target.startsWith("sig") && <Button size="sm" variant="ghost" onClick={() => { const i = Number(target.slice(3)); setTarget("name"); setLayout((l) => ({ ...l, signatures: l.signatures.filter((_, j) => j !== i) })); }}><Trash2 />Remove signature</Button>}
            </div>
            <div className="space-y-2"><Label htmlFor="tpl-title">Design name</Label><Input id="tpl-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          </>}

          <div className="flex gap-2 border-t pt-4">
            {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}><ChevronLeft />Back</Button>}
            {step < 1 ? <Button className="ml-auto" onClick={() => setStep(step + 1)}>Next: {STEPS[step + 1]}<ChevronRight /></Button>
              : <Button className="ml-auto" disabled={busy} onClick={() => void onSave()}>{busy ? <LoaderCircle className="animate-spin" /> : <Save />}Save design</Button>}
          </div>
          {step === 1 && id && <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void setLock(true)}><Lock />Lock as final design</Button>}
          {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
        </aside>}
      </div>
    </>}
    <SignatureCleaner file={pendingSig?.file ?? null} onCancel={() => setPendingSig(null)} onDone={(f) => { const i = pendingSig?.index; setPendingSig(null); if (i !== undefined) void uploadImage(f, "signature", i); }} />
  </main>;
}

function LogoRow({ label, url, checked, disabled, onToggle, action }: { label: string; url?: string | undefined; checked: boolean; disabled?: boolean; onToggle: (v: boolean) => void; action?: React.ReactNode }) {
  return <div className="flex items-center gap-2 rounded-md border p-2">
    <input type="checkbox" className="size-4 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onToggle(e.target.checked)} aria-label={`Show ${label}`} />
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded border bg-background">{url ? <img src={url} alt="" className="size-full object-contain" /> : <ImagePlus className="size-4 text-muted-foreground" />}</span>
    <span className="min-w-0 flex-1 truncate text-sm">{label}</span>{action}
  </div>;
}
