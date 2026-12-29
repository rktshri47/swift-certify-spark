import { PageTitle } from "@/components/PageTitle";
import { useQuery } from "@tanstack/react-query";
import { Camera, CameraOff, CheckCircle2, CloudOff, Download, Keyboard, UserCheck, LoaderCircle, RefreshCw, XCircle, IndianRupee } from "@/components/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { GateSource } from "@/lib/gate-rules";
import { roleLabel } from "@/lib/participant-roles";
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { SpotRegistration } from "@/components/SpotRegistration";
import { collectFeeAndCheckIn, getScanRoster, getStaffEvents, syncCheckins } from "@/lib/staff-data.functions";
import {
  applySyncResults, getCachedEvent, markFeeCollected, normalizeBadgeToken, pendingCheckins, precacheEventRoster,
  processGateCheckin, rosterStats, unsyncedCount, type CachedEvent,
} from "@/lib/offlineScanner";

type Result = { success: boolean; kind: "ok" | "duplicate" | "invalid" | "fee_due" | "confirm"; message: string; person?: { feeDue?: number; feeCategory?: string | undefined; name: string; organization?: string | undefined; role?: string | undefined; roleDetail?: string | undefined; certificateId: string; photoUrl?: string | undefined } };

// Short audible cue so volunteers at a noisy gate know the result without reading.
function playTone(ok: boolean) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = ok ? [880, 1320] : [220, 220];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = ok ? "sine" : "square"; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.17);
    });
    window.setTimeout(() => void ctx.close(), 800);
  } catch { /* sound is optional */ }
}
type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export function ScanPanel({ eventId: fixedId, embedded = false }: { eventId?: string | undefined; embedded?: boolean }) {
  const eventsQuery = useQuery({ queryKey: ["staff-events"], queryFn: () => getStaffEvents() });
  const events = eventsQuery.data ?? [];
  const [eventId, setEventId] = useState(fixedId ?? "");
  useEffect(() => { if (fixedId) setEventId(fixedId); }, [fixedId]);
  const [cached, setCached] = useState<CachedEvent | undefined>();
  const [stats, setStats] = useState({ total: 0, checkedIn: 0 });
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState<"" | "download" | "sync">("");
  const [note, setNote] = useState("");
  const [token, setToken] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastScan = useRef({ token: "", at: 0 });
  const syncing = useRef(false);
  const [typing, setTyping] = useState(false);
  // While staff look at a person, the camera must not replace them with the next badge.
  const confirming = useRef(false);
  const inFlight = useRef(false);
  useEffect(() => { confirming.current = result?.kind === "confirm"; }, [result]);

  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);

  const refresh = useCallback(async () => {
    if (!eventId) return;
    const [event, s, p] = await Promise.all([getCachedEvent(eventId), rosterStats(eventId), unsyncedCount(eventId)]);
    setCached(event); setStats(s); setPending(p);
  }, [eventId]);

  const sync = useCallback(async () => {
    if (!eventId || syncing.current || !navigator.onLine) return;
    const items = await pendingCheckins(eventId);
    if (!items.length) return;
    syncing.current = true; setBusy("sync");
    try {
      const { results } = await syncCheckins({ data: { eventId, checkins: items.map((p) => ({ certificateId: p.certificateId, checkedInAt: p.checkedInAt ?? new Date().toISOString() })) } });
      await applySyncResults(results);
      const dup = results.filter((r) => r.status === "duplicate").length;
      const unknown = results.filter((r) => r.status === "unknown").length;
      setNote(`Synced ${results.length - dup - unknown} check-in(s).${dup ? ` ${dup} were already checked in on another device.` : ""}${unknown ? ` ${unknown} badge(s) were not found.` : ""}`);
    } catch { setNote("Sync failed. Check-ins are saved on this device and will retry."); }
    finally { syncing.current = false; setBusy(""); await refresh(); }
  }, [eventId, refresh]);

  useEffect(() => {
    const update = () => { setOnline(navigator.onLine); if (navigator.onLine) void sync(); };
    update();
    window.addEventListener("online", update); window.addEventListener("offline", update);
    const timer = window.setInterval(() => void sync(), 20000);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); window.clearInterval(timer); };
  }, [sync]);

  useEffect(() => { void refresh(); setResult(null); setNote(""); }, [refresh]);

  async function download() {
    if (!eventId) return;
    setBusy("download"); setNote("");
    try {
      await sync();
      const roster = await getScanRoster({ data: { eventId } });
      await precacheEventRoster({ eventId, title: roster.eventTitle, downloadedAt: roster.downloadedAt }, roster.participants);
      setNote(`Guest list saved on this device: ${roster.participants.length} attendee(s).`);
    } catch { setNote("The guest list could not be downloaded."); }
    finally { setBusy(""); await refresh(); }
  }

  const clearTimer = useRef(0);
  const [collecting, setCollecting] = useState(false);
  async function collect(mode: "cash" | "upi") {
    if (!result?.person) return;
    if (!navigator.onLine) { setNote("Internet is needed to record a fee payment. Please connect and try again."); return; }
    setCollecting(true);
    try {
      const r = await collectFeeAndCheckIn({ data: { eventId, certificateId: result.person.certificateId, mode } });
      if (!r.ok) { setNote(r.message); return; }
      await markFeeCollected(result.person.certificateId, r.checkedInAt);
      setResult({ success: true, kind: "ok", message: r.message, person: { ...result.person, feeDue: 0 } });
      playTone(true);
      window.clearTimeout(clearTimer.current);
      clearTimer.current = window.setTimeout(() => setResult(null), 3000);
      await refresh();
    } catch { setNote("Could not record the payment. Please try again."); }
    finally { setCollecting(false); }
  }
  const check = useCallback(async (value: string, source: GateSource) => {
    if (!eventId || !value.trim() || inFlight.current) return;
    inFlight.current = true;
    let response: Result;
    try { response = await processGateCheckin(eventId, value, source); } finally { inFlight.current = false; }
    setResult(response);
    const good = response.success || response.kind === "confirm";
    if (response.kind !== "confirm") playTone(response.success);
    if (navigator.vibrate) navigator.vibrate(good ? 80 : [60, 60, 60]);
    // Clear the result automatically so the next person in line can be scanned.
    window.clearTimeout(clearTimer.current);
    if (response.kind !== "fee_due" && response.kind !== "confirm") clearTimer.current = window.setTimeout(() => setResult(null), response.success ? 3000 : 5000);
    await refresh();
    if (response.success) void sync();
  }, [eventId, refresh, sync]);

  // Camera scanning: native BarcodeDetector when available, jsQR fallback otherwise.
  useEffect(() => {
    if (!cameraOn) return;
    let stream: MediaStream | undefined;
    let frame = 0;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        const video = videoRef.current;
        if (!video || stopped) return;
        video.srcObject = stream; await video.play();
        const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        const detector = Native ? new Native({ formats: ["qr_code"] }) : null;
        const jsQR = detector ? null : (await import("jsqr")).default;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const tick = async () => {
          if (stopped) return;
          if (video.readyState >= 2) {
            let value = "";
            if (detector) value = (await detector.detect(video).catch(() => []))[0]?.rawValue ?? "";
            else if (jsQR && ctx) {
              canvas.width = video.videoWidth; canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0);
              value = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? "";
            }
            const t = normalizeBadgeToken(value);
            const now = Date.now();
            if (t && !confirming.current && (t !== lastScan.current.token || now - lastScan.current.at > 4000)) {
              lastScan.current = { token: t, at: now };
              void check(t, "camera");
            }
          }
          frame = window.setTimeout(() => void tick(), 250);
        };
        void tick();
      } catch { setCameraError("Camera unavailable. Allow camera access, or use Enter ID below."); setCameraOn(false); }
    })();
    return () => { stopped = true; window.clearTimeout(frame); stream?.getTracks().forEach((t) => t.stop()); };
  }, [cameraOn, check]);

  const ready = Boolean(cached);
  return <div className={embedded ? "max-w-2xl" : "mx-auto max-w-2xl p-4 pb-24 md:p-8"}>
    <div className="flex items-start justify-between gap-4">{embedded ? <p className="text-sm font-semibold">Gate check-in</p> : <div><PageTitle eyebrow="Gate check-in">Badge scanner</PageTitle></div>}<span className={`shrink-0 rounded-md px-3 py-1 text-xs font-semibold ${online ? "bg-success/10 text-success" : "bg-accent/20 text-accent-foreground"}`}>{online ? "Online" : <><CloudOff className="mr-1 inline size-3" />Offline</>}</span></div>
    {!embedded && <div className="mt-6">{eventsQuery.isLoading ? <p className="text-sm text-muted-foreground">Loading events…</p> : events.length ? <StaffEventSelect events={events} value={eventId} onValueChange={setEventId} /> : <p className="text-sm text-muted-foreground">No events are assigned to you.</p>}</div>}
    {eventId && <section className="mt-4 rounded-2xl border bg-card p-4"><div className="flex flex-wrap items-center gap-3"><div className="flex-1 text-sm">{ready ? <><p className="font-medium">{stats.checkedIn} of {stats.total} checked in</p><p className="text-muted-foreground">Guest list saved {new Date(cached!.downloadedAt).toLocaleString()}</p></> : <p className="text-muted-foreground">Download the guest list before scanning so the gate works without signal.</p>}<p className="mt-1 text-xs text-muted-foreground">Saved on this device only. Download it again on each phone you use at the gate.</p></div><Button variant={ready ? "outline" : "default"} disabled={!!busy || !online} onClick={() => void download()}>{busy === "download" ? <LoaderCircle className="animate-spin" /> : <Download />}{ready ? "Refresh list" : "Download guest list"}</Button></div></section>}
    <div className="relative mt-4 grid aspect-square max-h-[420px] w-full place-items-center overflow-hidden rounded-md bg-foreground text-background">
      <video ref={videoRef} playsInline muted className={`absolute inset-0 size-full object-cover ${cameraOn ? "" : "hidden"}`} />
      {cameraOn ? <div className="pointer-events-none relative size-3/5 rounded-md border-4 border-background/80" /> : <div className="px-6 text-center"><Camera className="mx-auto size-14 opacity-70" /><p className="mt-3 text-sm text-background/70">{cameraError || "Point the camera at the attendee's badge QR code."}</p></div>}
    </div>
    <Button className="mt-3 w-full" size="lg" variant={cameraOn ? "outline" : "default"} disabled={!ready} onClick={() => { setCameraError(""); setCameraOn(!cameraOn); }}>{cameraOn ? <><CameraOff />Stop camera</> : <><Camera />Start camera</>}</Button>
    {eventId && <div className="mt-3 grid grid-cols-2 gap-3">
      <SpotRegistration eventId={eventId} disabled={!ready} onDone={() => void refresh()} className="h-14 w-full text-base" />
      <Button size="lg" variant="secondary" className="h-14 w-full text-base" disabled={!ready} aria-expanded={typing} onClick={() => setTyping(!typing)}><Keyboard />Enter ID</Button>
    </div>}
    {typing && <form onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); void check(token, "typed"); setToken(""); }} className="mt-3 flex gap-2"><Input autoFocus value={token} onChange={(e) => setToken(e.target.value)} disabled={!ready} className="h-12 font-mono uppercase" placeholder="Type badge ID" aria-label="Badge ID" /><Button size="lg" variant="secondary" className="h-12" disabled={!ready || !token.trim()}>Find</Button></form>}
    {/* Pinned to the screen, above the phone's menu bar, so nobody has to scroll to see it. */}
    {result && <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-h-[75dvh] max-w-xl overflow-y-auto rounded-2xl bg-card shadow-xl md:bottom-6"><div role="status" aria-live="assertive" className={`rounded-2xl border-2 p-4 ${result.success ? "border-success bg-success/10" : result.kind === "confirm" ? "border-primary bg-primary/10" : result.kind === "fee_due" ? "border-ember bg-ember/15" : "border-destructive bg-destructive/10"}`}>
      <div className={`flex items-center gap-2 ${result.success ? "text-success" : result.kind === "confirm" ? "text-primary" : result.kind === "fee_due" ? "text-accent-foreground" : "text-destructive"}`}>{result.success ? <CheckCircle2 className="size-7 shrink-0" /> : result.kind === "confirm" ? <UserCheck className="size-7 shrink-0" /> : result.kind === "fee_due" ? <IndianRupee className="size-7 shrink-0" /> : <XCircle className="size-7 shrink-0" />}<strong className="text-xl">{result.message}</strong></div>
      {result.person ? <div className="mt-3 flex items-center gap-4">
        <div className="grid h-32 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-muted ring-2 ring-border">{result.person.photoUrl ? <img src={result.person.photoUrl} alt={`Photo of ${result.person.name}`} className="size-full object-cover" /> : <span className="px-1 text-center text-xs text-muted-foreground">No photo on file</span>}</div>
        <div className="min-w-0">
          <p className="text-2xl font-bold leading-tight">{result.person.name}</p>
          {result.person.organization && <p className="mt-1 text-sm text-muted-foreground">{result.person.organization}</p>}
          {result.person.role && <span className="mt-2 inline-block rounded-md bg-accent px-2 py-0.5 text-sm font-semibold text-accent-foreground">{roleLabel(result.person.role)}{result.person.roleDetail ? ` · ${result.person.roleDetail}` : ""}</span>}
          <p className="mt-2 font-mono text-xs text-muted-foreground">{result.person.certificateId}</p>
          {result.person.photoUrl && (result.success || result.kind === "confirm") && <p className="mt-1 text-xs font-medium">Match the face with the photo before letting them in.</p>}
        </div>
      </div> : null}
      {result.kind === "confirm" && result.person && <div className="mt-4 grid grid-cols-2 gap-3">
        <Button size="lg" variant="outline" onClick={() => setResult(null)}>Cancel</Button>
        <Button size="lg" onClick={() => void check(result.person!.certificateId, "confirmed")}><CheckCircle2 />Confirm entry</Button>
      </div>}
      {result.kind === "fee_due" && result.person && <div className="mt-4 space-y-2">
        <p className="text-sm">{result.person.feeCategory ? `Category: ${result.person.feeCategory}. ` : ""}Collect the fee, then tap below to let them in.</p>
        <Button size="lg" className="w-full" disabled={collecting} onClick={() => void collect("cash")}>{collecting ? <LoaderCircle className="animate-spin" /> : <IndianRupee />}Cash received — mark paid &amp; allow entry</Button>
        <Button size="lg" variant="outline" className="w-full" disabled={collecting} onClick={() => void collect("upi")}>Paid by UPI at counter</Button>
        <Button variant="ghost" className="w-full" onClick={() => setResult(null)}>Cancel</Button>
      </div>}
      {!result.person && <p className="mt-2 text-sm">Ask the attendee to show the pass from their registration, or check their name in the roster.</p>}
    </div></div>}
    <div className="mt-5 flex items-center justify-between gap-3 text-sm text-muted-foreground"><span>{pending} check-in{pending === 1 ? "" : "s"} waiting to sync</span>{pending > 0 && <Button variant="ghost" size="sm" disabled={!!busy || !online} onClick={() => void sync()}>{busy === "sync" ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}Sync now</Button>}</div>
    {note && <p className="mt-2 rounded-2xl bg-muted p-3 text-sm">{note}</p>}
  </div>;
}
