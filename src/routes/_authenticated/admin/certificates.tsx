import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { AlignCenter, LoaderCircle, Plus, Save, Trash2, Upload, Wand2 } from "lucide-react";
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
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { getStaffEvents } from "@/lib/staff-data.functions";
import { getEventTemplate, saveEventTemplate, uploadTemplateImage } from "@/lib/template.functions";
import { defaultLayout, FONT_CHOICES, PRESET_PREFIX, PRESET_THEMES, type FontKey, type TemplateLayout } from "@/lib/certificate-template";

function FontPick({ value, onChange, label }: { value: FontKey; onChange: (f: FontKey) => void; label: string }) {
  return <Select value={value} onValueChange={(v) => onChange(v as FontKey)}>
    <SelectTrigger className="h-9 flex-1" aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent>{(Object.keys(FONT_CHOICES) as FontKey[]).map((f) => <SelectItem key={f} value={f}><span style={{ fontFamily: FONT_CHOICES[f].stack }}>{FONT_CHOICES[f].label}</span></SelectItem>)}</SelectContent>
  </Select>;
}

export const Route = createFileRoute("/_authenticated/admin/certificates")({
  head: () => ({ meta: [
    { title: "Certificate designs — CerGeMA staff" },
    { name: "description", content: "Design certificate backgrounds, name placement, QR codes and signatures for each event." },
    { property: "og:title", content: "Certificate designs — CerGeMA staff" },
    { property: "og:description", content: "Design certificate layouts for CerGeMA events." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: DesignerPage,
});

type Target = "name" | "secondary" | "qr" | `sig${number}`;

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}

function DesignerPage() {
  const fetchEvents = useServerFn(getStaffEvents);
  const fetchTemplate = useServerFn(getEventTemplate);
  const save = useServerFn(saveEventTemplate);
  const upload = useServerFn(uploadTemplateImage);
  const eventsQuery = useQuery({ queryKey: ["staff-events"], queryFn: () => fetchEvents() });
  const events = eventsQuery.data ?? [];
  const [eventId, setEventId] = useState("");
  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);
  const tplQuery = useQuery({ queryKey: ["template", eventId], queryFn: () => fetchTemplate({ data: { eventId } }), enabled: !!eventId });

  const [id, setId] = useState<string | null>(null);
  const [title, setTitle] = useState("Participation certificate");
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [background, setBackground] = useState<string | null>(null);
  const [layout, setLayout] = useState<TemplateLayout>(defaultLayout);
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<Target>("name");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [pendingSig, setPendingSig] = useState<{ file: File; index: number } | null>(null);

  useEffect(() => {
    const t = tplQuery.data; if (!t) return;
    setId(t.id); setTitle(t.title); setOrientation(t.orientation); setBackground(t.backgroundUrl); setLayout(t.layout); setSigned(t.signed); setMsg("");
  }, [tplQuery.data]);

  const event = events.find((e) => e.id === eventId);
  const resolve = (v: string | null) => (v && v.startsWith("asset:") ? signed[v] ?? null : v);
  const previewTemplate = useMemo(() => ({
    orientation, backgroundUrl: resolve(background),
    layout: { ...layout, signatures: layout.signatures.map((s) => ({ ...s, imageUrl: resolve(s.imageUrl) })) },
  }), [orientation, background, layout, signed]);

  function place(x: number, y: number) {
    setLayout((l) => {
      if (target === "name") return { ...l, name: { ...l.name, x, y } };
      if (target === "secondary") return { ...l, secondary: { ...l.secondary, x, y } };
      if (target === "qr") return { ...l, qr: { ...l.qr, x, y } };
      const i = Number(target.slice(3));
      return { ...l, signatures: l.signatures.map((s, j) => (j === i ? { ...s, x, y } : s)) };
    });
  }

  async function uploadImage(file: File, kind: "background" | "signature", sigIndex?: number) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return setMsg("Use a PNG, JPG or WebP picture.");
    if (file.size > 3 * 1024 * 1024) return setMsg("Pictures must be under 3 MB.");
    setBusy(true); setMsg("");
    try {
      const r = await upload({ data: { eventId, kind, contentType: file.type as "image/png", base64: await fileToBase64(file) } });
      if (!r.ok) return setMsg(r.message);
      setSigned((m) => ({ ...m, [r.ref]: r.url }));
      if (kind === "background") setBackground(r.ref);
      else setLayout((l) => ({ ...l, signatures: l.signatures.map((s, j) => (j === sigIndex ? { ...s, imageUrl: r.ref } : s)) }));
    } catch { setMsg("The picture could not be uploaded."); } finally { setBusy(false); }
  }

  async function onSave() {
    setBusy(true); setMsg("");
    try {
      const r = await save({ data: { eventId, id, title, orientation, backgroundUrl: background, layout } });
      if (r.ok) { setId(r.id); setMsg("Design saved. New downloads will use it."); } else setMsg(r.message);
    } catch { setMsg("The design could not be saved. Check the signature names and try again."); } finally { setBusy(false); }
  }

  function applyPreset(id: string) {
    const p = PRESET_THEMES.find((t) => t.id === id); if (!p) return;
    setBackground(PRESET_PREFIX + id);
    setLayout((l) => ({ ...l, name: { ...l.name, color: p.ink, font: p.nameFont, y: 0.49 }, secondary: { ...l.secondary, color: p.muted, font: p.bodyFont, y: 0.57 } }));
  }

  function fillFromEvent() {
    if (!event) return;
    const date = event.startDate ? new Date(event.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "";
    const text = `for participating in {event}${date ? `\nheld on ${date}` : ""}${event.venueName ? ` at ${event.venueName}` : ""}`.slice(0, 200);
    setLayout((l) => {
      const sigs = event.speakers.length ? event.speakers.map((s, i, a) => ({
        x: a.length === 1 ? 0.3 : [0.25, 0.5, 0.75][i] ?? 0.5, y: 0.82, name: s.name, title: s.role, imageUrl: l.signatures[i]?.imageUrl ?? null,
      })) : l.signatures;
      return { ...l, secondary: { ...l.secondary, text }, signatures: sigs };
    });
    setMsg(event.speakers.length ? "Filled the line under the name and signatures from the event's speakers. Check the titles and save." : "Filled the line under the name. Add speakers to the event to fill signatures too.");
  }

  const targets: { key: Target; label: string }[] = [
    { key: "name", label: "Name" }, { key: "secondary", label: "Line under name" }, { key: "qr", label: "QR code" },
    ...layout.signatures.map((s, i) => ({ key: `sig${i}` as Target, label: s.name || `Signature ${i + 1}` })),
  ];

  // Approximate on-page boxes (fractions of the page) for the drag handles.
  const PW = orientation === "portrait" ? 2480 : 3508, PH = orientation === "portrait" ? 3508 : 2480;
  const secLines = Math.max(1, layout.secondary.text.split("\n").length);
  const dragItems: DragItem[] = [
    { key: "name", label: "Name", x: layout.name.x, y: layout.name.y, w: 0.7, h: (layout.name.size * 2 * 1.3) / PH, anchor: "baseline" },
    { key: "secondary", label: "Line under name", x: layout.secondary.x, y: layout.secondary.y, w: 0.7, h: (layout.secondary.size * 2 * (1.1 + (secLines - 1) * 1.4)) / PH, anchor: "baseline" },
    { key: "qr", label: "QR code", x: layout.qr.x, y: layout.qr.y, w: layout.qr.size, h: (layout.qr.size * PW) / PH, anchor: "center" },
    ...layout.signatures.map((s, i) => ({ key: `sig${i}`, label: s.name || `Signature ${i + 1}`, x: s.x, y: s.y + 0.012, w: 300 * 2 / PW, h: 230 * 2 / PH, anchor: "center" as const })),
  ];
  function moveItem(key: string, x: number, y: number) {
    setLayout((l) => {
      if (key === "name") return { ...l, name: { ...l.name, x, y } };
      if (key === "secondary") return { ...l, secondary: { ...l.secondary, x, y } };
      if (key === "qr") return { ...l, qr: { ...l.qr, x, y } };
      const i = Number(key.slice(3));
      return { ...l, signatures: l.signatures.map((s, j) => (j === i ? { ...s, x, y: y - 0.012 } : s)) };
    });
  }
  function centerSelected() { const it = dragItems.find((d) => d.key === target); if (it) moveItem(it.key, 0.5, it.y); }

  return <main className="mx-auto max-w-7xl p-4 pb-24 md:p-8">
    <h1 className="font-display text-3xl">Certificate designs</h1>
    <p className="mt-1 text-sm text-muted-foreground">Choose a background, then drag the name, text, QR code and signatures where you want them.</p>
    <div className="mt-6">{events.length ? <StaffEventSelect events={events} value={eventId} onValueChange={setEventId} /> : <p className="text-sm text-muted-foreground">{eventsQuery.isLoading ? "Loading events…" : "No events are assigned to you."}</p>}</div>
    {tplQuery.isError && <p className="mt-4 text-sm text-destructive">You cannot manage certificates for this event.</p>}
    {eventId && tplQuery.data && <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="flex flex-wrap items-center gap-2">{targets.map((t) => <Button key={t.key} size="sm" variant={target === t.key ? "default" : "outline"} onClick={() => setTarget(t.key)}>{t.label}</Button>)}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={centerSelected}><AlignCenter />Center</Button></div>
        <div className="relative">
          <CertificateRenderer preview template={previewTemplate} participant={{ certificateId: "CGM-2026-SAMPLE", nameEnglish: "Aarav Sharma", nameLocal: "आरव शर्मा", eventTitle: event?.title ?? "Event", organizationName: event?.organizationName ?? "Organization", hash: "0".repeat(64) }} />
          <CertificateDragLayer items={dragItems} selected={target} onSelect={(k) => setTarget(k as Target)} onMove={moveItem} />
        </div>
        <p className="text-xs text-muted-foreground">Drag a box to move it — it snaps to the middle line. Arrow keys nudge the selected item (hold Shift for bigger steps).</p>
      </section>
      <aside className="space-y-5 rounded-md border bg-card p-5">
        <div className="space-y-2"><Label htmlFor="tpl-title">Design name</Label><Input id="tpl-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="space-y-2"><Label>Page direction</Label><div className="flex gap-2">{(["landscape", "portrait"] as const).map((o) => <Button key={o} size="sm" variant={orientation === o ? "default" : "outline"} onClick={() => setOrientation(o)}>{o === "landscape" ? "Wide" : "Tall"}</Button>)}</div></div>
        <div className="space-y-2"><Label>Background</Label>
          <Tabs defaultValue={background && !background.startsWith(PRESET_PREFIX) ? "upload" : "preset"}>
            <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="preset">Ready</TabsTrigger><TabsTrigger value="upload">Upload</TabsTrigger><TabsTrigger value="ai">AI studio</TabsTrigger></TabsList>
            <TabsContent value="ai">
              <AiBackgroundStudio key={eventId} eventId={eventId} orientation={orientation}
                suggestion={`Elegant certificate border for "${event?.title ?? "an event"}" by ${event?.organizationName ?? "the organizer"}; tasteful colours and ornaments suited to the theme.`}
                onDone={(ref, url) => { setSigned((m) => ({ ...m, [ref]: url })); setBackground(ref); }} />
            </TabsContent>
            <TabsContent value="preset" className="grid grid-cols-2 gap-2">
              {PRESET_THEMES.map((p) => { const on = background === PRESET_PREFIX + p.id; return <button key={p.id} type="button" onClick={() => applyPreset(p.id)} title={p.description}
                className={`rounded-md border p-2 text-left text-xs transition ${on ? "border-primary ring-2 ring-primary" : "hover:border-primary/60"}`}>
                <span className="mb-1.5 block h-10 rounded-sm border-4" style={{ background: `linear-gradient(135deg, ${p.paper[0]}, ${p.paper[1]})`, borderColor: p.frame, boxShadow: `inset 0 0 0 2px ${p.accent}` }} />
                <span className="font-semibold">{p.label}</span></button>; })}
              <p className="col-span-2 text-xs text-muted-foreground">Free. Drawn sharply for print. Picking one also sets matching colours and fonts.</p>
            </TabsContent>
            <TabsContent value="upload" className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-3 text-sm"><Upload className="size-4" />{background && !background.startsWith(PRESET_PREFIX) ? "Replace picture" : "Upload a blank certificate (no names)"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadImage(f, "background"); e.target.value = ""; }} /></label>
              <p className="text-xs text-muted-foreground">Best size: 3508 × 2480 pixels (wide) or 2480 × 3508 (tall), under 3 MB.</p>
              {background && <Button size="sm" variant="ghost" onClick={() => setBackground(null)}>Use the standard background</Button>}
            </TabsContent>
          </Tabs>
        </div>
        <Button variant="secondary" className="w-full" onClick={fillFromEvent}><Wand2 />Fill from event details</Button>
        <div className="space-y-2"><Label>Name size: {layout.name.size}</Label><Slider min={16} max={120} step={1} value={[layout.name.size]} onValueChange={(v) => setLayout((l) => ({ ...l, name: { ...l.name, size: v[0] ?? 58 } }))} />
          <div className="flex gap-2"><Input type="color" className="h-9 w-20 p-1" value={layout.name.color} onChange={(e) => setLayout((l) => ({ ...l, name: { ...l.name, color: e.target.value } }))} aria-label="Name colour" />
            <FontPick value={layout.name.font ?? "serif"} onChange={(f) => setLayout((l) => ({ ...l, name: { ...l.name, font: f } }))} label="Name font" /></div></div>
        <div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="tpl-sec">Line under name</Label><AiWriter kind="citation" label="AI citation" eventTitle={event?.title ?? ""} organizationId={event?.organizationId ?? ""} onApply={(r) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: r.text } }))} /></div>
          <Textarea id="tpl-sec" rows={2} value={layout.secondary.text} onChange={(e) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, text: e.target.value } }))} />
          <p className="text-xs text-muted-foreground">Use {"{event}"} and {"{organization}"} to fill in names automatically.</p>
          <Label>Text size: {layout.secondary.size}</Label><Slider min={10} max={60} step={1} value={[layout.secondary.size]} onValueChange={(v) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, size: v[0] ?? 28 } }))} />
          <FontPick value={layout.secondary.font ?? "serif"} onChange={(f) => setLayout((l) => ({ ...l, secondary: { ...l.secondary, font: f } }))} label="Text font" /></div>
        <div className="space-y-2"><Label>QR code size</Label><Slider min={0.05} max={0.3} step={0.005} value={[layout.qr.size]} onValueChange={(v) => setLayout((l) => ({ ...l, qr: { ...l.qr, size: v[0] ?? 0.085 } }))} /></div>
        <div className="space-y-3"><div className="flex items-center justify-between"><Label>Signatures</Label>
          <Button size="sm" variant="outline" disabled={layout.signatures.length >= 3} onClick={() => setLayout((l) => ({ ...l, signatures: [...l.signatures, { x: [0.25, 0.5, 0.75][l.signatures.length] ?? 0.5, y: 0.8, name: "", title: "", imageUrl: null }] }))}><Plus />Add</Button></div>
          {layout.signatures.map((s, i) => <div key={i} className="space-y-2 rounded-md border p-3">
            <Input placeholder="Name" value={s.name} onChange={(e) => setLayout((l) => ({ ...l, signatures: l.signatures.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) }))} />
            <Input placeholder="Title, e.g. Director" value={s.title} onChange={(e) => setLayout((l) => ({ ...l, signatures: l.signatures.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) }))} />
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1 text-xs text-primary"><Upload className="size-3" />{s.imageUrl ? "Replace signature" : "Upload signature"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPendingSig({ file: f, index: i }); e.target.value = ""; }} /></label>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { setTarget("name"); setLayout((l) => ({ ...l, signatures: l.signatures.filter((_, j) => j !== i) })); }}><Trash2 />Remove</Button>
            </div>
          </div>)}
        </div>
        <Button className="w-full" disabled={busy} onClick={() => void onSave()}>{busy ? <LoaderCircle className="animate-spin" /> : <Save />}Save design</Button>
        {msg && <p className="text-sm text-muted-foreground" role="status">{msg}</p>}
      </aside>
    </div>}
    <SignatureCleaner file={pendingSig?.file ?? null} onCancel={() => setPendingSig(null)} onDone={(f) => { const i = pendingSig?.index; setPendingSig(null); if (i !== undefined) void uploadImage(f, "signature", i); }} />
  </main>;
}
