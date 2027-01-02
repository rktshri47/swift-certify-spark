import { useEffect, useRef, useState } from "react";
import { Download, ImageDown, LoaderCircle } from "@/components/icons";
import { Button } from "@/components/ui/button";
import certificateBackground from "@/assets/certificate-bg.jpg.asset.json";
import { certificateName, defaultLayout, FONT_CHOICES, presetFromRef, printParts, type CertificateTemplate, type PrintOptions, signatureScale, signatureTextWidth } from "@/lib/certificate-template";
import { drawPreset } from "@/lib/certificate-presets";
import { coverRect } from "@/lib/picture-fit";
import { safeArea } from "@/lib/certificate-safe-area";
import { certificateGroupDisplay, certificateGroupLine, certificatePersonalEnabled, certificatePersonLines, roleCitation } from "@/lib/participant-roles";
import { wrapLines } from "@/lib/canvas-text";
import { drawFitWrapped } from "@/lib/canvas-text";
import { markCertificateDownloaded } from "@/lib/certificate.functions";
import { loadCertificateImage as loadImage } from "@/lib/certificate-image-cache";
import { ensureCertificateFonts } from "@/lib/certificate-fonts";
import { batchDateLines, type CertificateBatch } from "@/lib/certificate-batch";
import { splitCertLanguage } from "@/lib/certificate-phrases";
import { buildCertificateText, DEFAULT_INCLUDE } from "@/lib/certificate-content";

function track(p: { certificateId: string; hash: string; sample?: boolean }) { if (p.sample || !p.hash || p.hash.length < 16) return; void markCertificateDownloaded({ data: { certificateId: p.certificateId, hash: p.hash } }).catch(() => {}); }

type Participant = { certificateId: string; nameEnglish: string; nameLocal?: string | null; eventTitle: string; organizationName: string; hash: string; role?: string; roleDetail?: string | null; roleWith?: string[]; poweredBy?: boolean; sample?: boolean; certificateBatch?: CertificateBatch | null; guardianName?: string | null; recipientOrganization?: string | null; designation?: string | null; groupName?: string | null; groupRole?: string | null };

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, stack: string, maxW: number) {
  let s = size; ctx.font = `${weight} ${s}px ${stack}`;
  while (s > 12 && ctx.measureText(text).width > maxW) { s -= 2; ctx.font = `${weight} ${s}px ${stack}`; }
  return s;
}

/** Draws one certificate at print quality onto the given canvas. Shared by preview and batch printing. */
export async function drawCertificate(canvas: HTMLCanvasElement, participant: Participant, template?: CertificateTemplate | null, print?: PrintOptions) {
  const parts = printParts(print);
  const portrait = template?.orientation === "portrait";
  const batch = participant.certificateBatch;
  const batchText = batch && !template ? buildCertificateText({ title: participant.eventTitle, organizationName: participant.organizationName, startDate: null, endDate: null, venueName: "", partnerNames: [], certificateBatch: batch }, DEFAULT_INCLUDE) : null;
  const layout = template?.layout ?? (batchText ? { ...defaultLayout, heading: batchText.heading, subtitle: batchText.subtitle, secondary: { ...defaultLayout.secondary, text: batchText.body } } : defaultLayout);
  const preset = presetFromRef(template?.backgroundUrl);
  const W = portrait ? 2480 : 3508, H = portrait ? 3508 : 2480, k = 2;
  const size = Math.round(layout.qr.size * W);
  const qrReady = import("qrcode").then(async ({ default: QRCode }) =>
    loadImage(await QRCode.toDataURL(`${window.location.origin}/verify/${participant.certificateId}`, { margin: 1, width: size, color: { dark: "#17211d", light: "#ffffff" } })));
  const sources = [
    ...(!preset && parts.background ? [template?.backgroundUrl || certificateBackground.url] : []),
    ...(parts.background ? (layout.logos ?? []).map(logo => logo.imageUrl) : []),
    ...(parts.signatureImages ? layout.signatures.map(signature => signature.imageUrl) : []),
  ].filter((src): src is string => Boolean(src));
  // Decode every required asset together before drawing anything, including the QR.
  const fontsReady = ensureCertificateFonts(JSON.stringify([participant, layout.heading, layout.subtitle, layout.signatures.map((x) => [x.name, x.title])])).then(() => document.fonts.ready);
  const [qr] = await Promise.all([qrReady, fontsReady, ...sources.map(loadImage)]);
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("no canvas");
  // True A4 at 300 DPI. Layout sizes are authored on a 150 DPI grid, scaled by k.
  canvas.width = W; canvas.height = H;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  const fill = (t?: string) => (t ?? "").replaceAll("{event}", participant.eventTitle).replaceAll("{organization}", participant.organizationName);
  if (!parts.background) { /* pre-printed paper: the sheet already carries the design */ }
  else if (preset) drawPreset(ctx, preset, W, H, k, { organizationName: participant.organizationName, heading: fill(layout.heading), subtitle: fill(layout.subtitle), headingStyle: layout.headingStyle, subtitleStyle: layout.subtitleStyle });
  else {
    try {
      const picture = await loadImage(template?.backgroundUrl || certificateBackground.url);
      const at = template?.backgroundUrl && layout.backgroundFit ? coverRect(picture, { width: W, height: H }, layout.backgroundFit) : { x: 0, y: 0, width: W, height: H };
      ctx.drawImage(picture, at.x, at.y, at.width, at.height);
    } catch { /* plain background */ }
    ctx.textAlign = "center";
    let subY = H * 0.36;
    if (layout.heading?.trim()) {
      const hs = layout.headingStyle, hx = (hs?.x ?? 0.5) * W, hsc = hs?.scale ?? 1;
      const hStack = FONT_CHOICES[hs?.font ?? layout.name.font ?? "serif"].stack, text = fill(layout.heading).toUpperCase();
      ctx.fillStyle = layout.name.color;
      const h = drawFitWrapped(ctx, text, { weight: "700", size: 92 * k * hsc, min: 40 * k * hsc, stack: hStack, maxW: W * 0.76, maxLines: 2, x: hx, y: (hs?.y ?? 0.26) * H, step: 2 * k });
      // Elegant divider: two hairlines with a centre diamond
      const dy = h.bottom + h.size * 0.45, half = Math.min(W * 0.16, h.widest / 2);
      ctx.strokeStyle = layout.name.color; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5 * k;
      ctx.beginPath(); ctx.moveTo(hx - half, dy); ctx.lineTo(hx - 14 * k, dy); ctx.moveTo(hx + 14 * k, dy); ctx.lineTo(hx + half, dy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx, dy - 7 * k); ctx.lineTo(hx + 7 * k, dy); ctx.lineTo(hx, dy + 7 * k); ctx.lineTo(hx - 7 * k, dy); ctx.closePath(); ctx.fillStyle = layout.name.color; ctx.fill(); ctx.globalAlpha = 1;
      subY = Math.max(H * 0.36, dy + 50 * k);
    }
    if (layout.subtitle?.trim()) { const ss = layout.subtitleStyle, sc = ss?.scale ?? 1; ctx.fillStyle = layout.secondary.color; drawFitWrapped(ctx, fill(layout.subtitle), { weight: "italic", size: 32 * k * sc, min: 22 * k * sc, stack: FONT_CHOICES[ss?.font ?? "serif"].stack, maxW: W * 0.72, maxLines: 2, x: (ss?.x ?? 0.5) * W, y: ss ? ss.y * H : subY, step: 2 * k }); }
  }
  for (const logo of parts.background ? layout.logos ?? [] : []) {
    if (!logo.imageUrl) continue;
    // Keep logos in true proportion and cap height so tall logos never dominate the row
    try {
      const img = await loadImage(logo.imageUrl);
      // Circular seal: white disc, double ring with soft raised shadow, logo fitted inside
      const r = logo.size * W * 0.5, cx = logo.x * W, cy = logo.y * H;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = r * 0.18; ctx.shadowOffsetY = r * 0.06;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.lineWidth = Math.max(2, r * 0.07); ctx.strokeStyle = layout.name.color;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = Math.max(1, r * 0.025);
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.clip();
      const inner = r * 1.5, k = Math.min(inner / img.width, inner / img.height), w = img.width * k, h = img.height * k;
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      ctx.restore();
    } catch { /* skip */ }
  }
  ctx.textAlign = "center";
  const n = layout.name;
  const nStack = FONT_CHOICES[n.font ?? "serif"].stack;
  const nameText = certificateName(layout.nameMode, participant.nameEnglish, participant.nameLocal, layout.nameOrder);
  fitFont(ctx, nameText, "700", n.size * k, nStack, W * 0.78);
  ctx.fillStyle = n.color; ctx.fillText(nameText, n.x * W, n.y * H);
  const s = layout.secondary;
  ctx.fillStyle = s.color; ctx.font = `${s.size * k}px ${FONT_CHOICES[s.font ?? "serif"].stack}`;
  const bodyText = (((layout.smartCitation ?? true) && roleCitation(participant.role, participant.roleDetail, "{event}", layout.certLanguage, participant.roleWith)) || s.text).replaceAll("{event}", participant.eventTitle).replaceAll("{organization}", participant.organizationName)
    ;
  const personalLines = certificatePersonalEnabled(template, Boolean(participant.guardianName?.trim())) ? certificatePersonLines(participant, layout.certLanguage) : [];
  const groupLine = certificateGroupLine(participant, certificateGroupDisplay(template), layout.certLanguage);
  if (parts.wording && (batch || personalLines.length || groupLine)) {
    const dates = batch ? splitCertLanguage(layout.certLanguage).flatMap((lang) => batchDateLines(batch, lang)) : [];
    const text = [groupLine, ...personalLines, bodyText, ...dates].filter(Boolean).join("\n");
    const limits = [...layout.signatures.map((sig) => sig.y - 0.08), layout.qr.y - layout.qr.size * W / H / 2 - 0.02, 0.88].filter((y) => y > s.y);
    const available = Math.max(H * 0.08, (Math.min(...limits) - s.y) * H);
    let fontSize = s.size * k;
    let lines: string[] = [];
    do {
      ctx.font = `${fontSize}px ${FONT_CHOICES[s.font ?? "serif"].stack}`;
      lines = wrapLines(ctx, text, W * 0.76);
      if (lines.length * fontSize * 1.4 <= available) break;
      fontSize -= k;
    } while (fontSize > 12 * k);
    ctx.font = `${fontSize}px ${FONT_CHOICES[s.font ?? "serif"].stack}`;
    lines = wrapLines(ctx, text, W * 0.76);
    lines.forEach((line, i) => ctx.fillText(line, s.x * W, s.y * H + i * fontSize * 1.4));
  } else if (parts.wording) wrapLines(ctx, bodyText, W * 0.76).forEach((line, i) => ctx.fillText(line, s.x * W, s.y * H + i * s.size * k * 1.4));
  for (const [si, sig] of layout.signatures.entries()) {
    const x = sig.x * W, y = sig.y * H, sigW = signatureTextWidth(layout.signatures, si) * W, sc = signatureScale(sig);
    if (sig.imageUrl && parts.signatureImages) { try { const img = await loadImage(sig.imageUrl); const h = 90 * k * sc, w = (img.width / img.height) * h; ctx.drawImage(img, x - w / 2, y - h - 12 * k, w, h); } catch { /* skip */ } }
    if (!parts.background) continue;
    ctx.strokeStyle = preset?.muted ?? "#4e5b55"; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(x - 140 * k * sc, y - 6 * k); ctx.lineTo(x + 140 * k * sc, y - 6 * k); ctx.stroke();
    // Name always first and bold on its own line; the designation wraps below it inside this signature's own width.
    ctx.fillStyle = preset?.ink ?? "#17211d";
    const nm = drawFitWrapped(ctx, sig.name, { weight: "600", size: 24 * k * sc, min: Math.min(15 * k, 24 * k * sc), step: k, stack: FONT_CHOICES.sans.stack, maxW: sigW, maxLines: 1, x, y: y + 24 * k * sc });
    ctx.fillStyle = preset?.muted ?? "#4e5b55";
    if (sig.title.trim()) drawFitWrapped(ctx, sig.title, { weight: "400", size: 18 * k * sc, min: Math.min(13 * k, 18 * k * sc), step: k, stack: FONT_CHOICES.sans.stack, maxW: sigW, maxLines: 2, x, y: nm.bottom + 26 * k * sc, lineHeight: 1.25 });
  }
  ctx.drawImage(qr, layout.qr.x * W - size / 2, layout.qr.y * H - size / 2, size, size);
  // Footer: permanent ID + forensic micro-hash. Older designs print it at the paper edge, newer ones inside the frame.
  const inside = layout.footer === "inside" ? safeArea(template?.backgroundUrl, portrait ? "portrait" : "landscape") : null;
  const footL = inside ? inside.left * W : 90 * k, footR = inside ? inside.right * W : W - 90 * k, footY = inside ? inside.bottom * H - 4 * k : H - 22 * k;
  ctx.font = `600 ${15 * k}px monospace`; ctx.fillStyle = preset?.muted ?? "#55635c";
  ctx.textAlign = "left"; ctx.fillText(`ID ${participant.certificateId}`, footL, footY);
  ctx.textAlign = "right"; ctx.font = `${11 * k}px monospace`;
  if (parts.background) ctx.fillText(`SHA-256 ${participant.hash}`, footR, footY);
  if (participant.sample) {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.atan2(H, W)); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.globalAlpha = 0.13; ctx.fillStyle = "#b42318"; ctx.font = `800 ${150 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillText("SAMPLE", 0, -60 * k);
    ctx.font = `700 ${46 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillText("केवल जाँच हेतु · For testing only", 0, 70 * k); ctx.restore();
  }
  if (participant.poweredBy && parts.background) {
    // Sits on the footer strip outside every border; moves to its own line if it would collide with the ID or hash
    const label = "Powered by Utsara · A Mangal Hands Initiative";
    ctx.textAlign = "center"; ctx.font = `600 ${13 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillStyle = preset?.ink ?? "#17211d";
    ctx.save(); ctx.font = `600 ${15 * k}px monospace`; const idW = ctx.measureText(`ID ${participant.certificateId}`).width; ctx.font = `${11 * k}px monospace`; const hashW = ctx.measureText(`SHA-256 ${participant.hash}`).width; ctx.restore();
    const half = ctx.measureText(label).width / 2, gap = 24 * k;
    const fits = W / 2 - half > footL + idW + gap && W / 2 + half < footR - hashW - gap;
    ctx.globalAlpha = 0.85; ctx.fillText(label, W / 2, fits ? footY : inside ? footY - 20 * k : H - 6 * k); ctx.globalAlpha = 1;
  }
}

export function CertificateRenderer({ participant, template, preview, onPick, sampleDownload }: {
  participant: Participant; template?: CertificateTemplate | null; preview?: boolean; onPick?: (x: number, y: number) => void; sampleDownload?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);
  const [hasFrame, setHasFrame] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const portrait = template?.orientation === "portrait";
  const participantKey = JSON.stringify(participant);
  const templateKey = JSON.stringify(template);

  useEffect(() => {
    let cancelled = false;
    setRendering(true); setError("");
    async function render() {
      const buffer = document.createElement("canvas");
      try {
        await drawCertificate(buffer, JSON.parse(participantKey) as Participant, templateKey ? JSON.parse(templateKey) as CertificateTemplate | null : undefined);
        if (cancelled) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) return;
        // Commit the complete frame synchronously; stale edits never overwrite newer ones.
        canvas.width = buffer.width; canvas.height = buffer.height;
        ctx.drawImage(buffer, 0, 0);
        setHasFrame(true); setRendering(false);
      } catch {
        if (!cancelled) { setRendering(false); setError("Certificate could not be loaded. Please try again."); }
      } finally { buffer.width = 0; buffer.height = 0; }
    }
    const timer = window.setTimeout(() => void render(), preview ? 60 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [participantKey, templateKey, preview, retry]);

  function png() { const a = document.createElement("a"); a.download = `Certificate_${participant.certificateId}.png`; a.href = canvasRef.current?.toDataURL("image/png", 1) ?? ""; a.click(); track(participant); }
  async function pdf() {
    const canvas = canvasRef.current; if (!canvas) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: portrait ? "portrait" : "landscape", unit: "mm", format: "a4" });
    const w = portrait ? 210 : 297, h = portrait ? 297 : 210;
    doc.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, w, h);
    doc.save(participant.sample ? `Sample_certificate_${participant.nameEnglish.replace(/\W+/g, "_")}.pdf` : `Certificate_${participant.certificateId}.pdf`);
    track(participant);
  }
  function pick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!onPick) return; const r = e.currentTarget.getBoundingClientRect();
    onPick(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  }
  return <div className="space-y-4">
    <div aria-busy={rendering} className={`relative overflow-hidden rounded-md border bg-muted ${!hasFrame ? portrait ? "aspect-[2480/3508]" : "aspect-[3508/2480]" : ""}`}>
      <canvas ref={canvasRef} onClick={pick} className={`block h-auto w-full transition-opacity duration-200 motion-reduce:transition-none ${hasFrame ? "opacity-100" : "opacity-0"} ${onPick ? "cursor-crosshair" : ""}`} aria-label="Certificate preview" />
      {rendering && (!hasFrame
        ? <div role="status" aria-label="Loading certificate" className="pointer-events-none absolute inset-0 grid place-items-center bg-background"><LoaderCircle className="size-7 animate-spin motion-reduce:animate-none text-primary" /></div>
        : <div role="status" aria-label="Updating certificate" className="pointer-events-none absolute right-2 top-2 rounded-md bg-background p-2"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none text-primary" /></div>)}
    </div>
    {error && <div role="alert" className="flex flex-wrap items-center gap-2"><p className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={() => setRetry(value => value + 1)}>Try again</Button></div>}
    {sampleDownload && <Button variant="outline" onClick={() => void pdf()} disabled={rendering || !hasFrame || Boolean(error)}><Download />Download sample PDF (free test)</Button>}
    {!preview && <div className="flex flex-wrap gap-2"><Button onClick={() => void pdf()} disabled={rendering || !hasFrame || Boolean(error)}><Download />Download PDF</Button><Button variant="outline" onClick={png} disabled={rendering || !hasFrame || Boolean(error)}><ImageDown />Save PNG</Button></div>}
  </div>;
}
