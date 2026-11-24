import { useEffect, useRef, useState } from "react";
import { Download, ImageDown, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import certificateBackground from "@/assets/certificate-bg.jpg.asset.json";
import { certificateName, defaultLayout, FONT_CHOICES, presetFromRef, type CertificateTemplate } from "@/lib/certificate-template";
import { drawPreset } from "@/lib/certificate-presets";
import { roleCitation } from "@/lib/participant-roles";
import { wrapLines } from "@/lib/canvas-text";
import { drawFitWrapped } from "@/lib/canvas-text";
import { markCertificateDownloaded } from "@/lib/certificate.functions";

function track(p: { certificateId: string; hash: string; sample?: boolean }) { if (p.sample || !p.hash || p.hash.length < 16) return; void markCertificateDownloaded({ data: { certificateId: p.certificateId, hash: p.hash } }).catch(() => {}); }

type Participant = { certificateId: string; nameEnglish: string; nameLocal?: string | null; eventTitle: string; organizationName: string; hash: string; role?: string; roleDetail?: string | null; poweredBy?: boolean; sample?: boolean };

async function loadImage(src: string) {
  const img = new Image(); img.crossOrigin = "anonymous"; img.src = src; await img.decode(); return img;
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, stack: string, maxW: number) {
  let s = size; ctx.font = `${weight} ${s}px ${stack}`;
  while (s > 12 && ctx.measureText(text).width > maxW) { s -= 2; ctx.font = `${weight} ${s}px ${stack}`; }
  return s;
}

/** Draws one certificate at print quality onto the given canvas. Shared by preview and batch printing. */
export async function drawCertificate(canvas: HTMLCanvasElement, participant: Participant, template?: CertificateTemplate | null) {
  const portrait = template?.orientation === "portrait";
  const layout = template?.layout ?? defaultLayout;
  await document.fonts.ready;
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("no canvas");
  // True A4 at 300 DPI. Layout sizes are authored on a 150 DPI grid, scaled by k.
  const W = portrait ? 2480 : 3508, H = portrait ? 3508 : 2480, k = 2;
  canvas.width = W; canvas.height = H;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  const preset = presetFromRef(template?.backgroundUrl);
  const fill = (t?: string) => (t ?? "").replaceAll("{event}", participant.eventTitle).replaceAll("{organization}", participant.organizationName);
  if (preset) drawPreset(ctx, preset, W, H, k, { organizationName: participant.organizationName, heading: fill(layout.heading), subtitle: fill(layout.subtitle), headingStyle: layout.headingStyle, subtitleStyle: layout.subtitleStyle });
  else {
    try { ctx.drawImage(await loadImage(template?.backgroundUrl || certificateBackground.url), 0, 0, W, H); } catch { /* plain background */ }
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
  for (const logo of layout.logos ?? []) {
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
  const nameText = certificateName(layout.nameMode, participant.nameEnglish, participant.nameLocal);
  fitFont(ctx, nameText, "700", n.size * k, nStack, W * 0.78);
  ctx.fillStyle = n.color; ctx.fillText(nameText, n.x * W, n.y * H);
  const s = layout.secondary;
  ctx.fillStyle = s.color; ctx.font = `${s.size * k}px ${FONT_CHOICES[s.font ?? "serif"].stack}`;
  const bodyText = (((layout.smartCitation ?? true) && roleCitation(participant.role, participant.roleDetail, "{event}", layout.certLanguage)) || s.text).replaceAll("{event}", participant.eventTitle).replaceAll("{organization}", participant.organizationName)
    ;
  wrapLines(ctx, bodyText, W * 0.76).forEach((line, i) => ctx.fillText(line, s.x * W, s.y * H + i * s.size * k * 1.4));
  for (const sig of layout.signatures) {
    const x = sig.x * W, y = sig.y * H;
    if (sig.imageUrl) { try { const img = await loadImage(sig.imageUrl); const h = 90 * k, w = (img.width / img.height) * h; ctx.drawImage(img, x - w / 2, y - h - 12 * k, w, h); } catch { /* skip */ } }
    ctx.strokeStyle = preset?.muted ?? "#4e5b55"; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(x - 140 * k, y - 6 * k); ctx.lineTo(x + 140 * k, y - 6 * k); ctx.stroke();
    ctx.fillStyle = preset?.ink ?? "#17211d"; ctx.font = `600 ${24 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillText(sig.name, x, y + 24 * k);
    ctx.fillStyle = preset?.muted ?? "#4e5b55"; ctx.font = `${18 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillText(sig.title, x, y + 50 * k);
  }
  const QRCode = (await import("qrcode")).default;
  const size = Math.round(layout.qr.size * W);
  const qr = await loadImage(await QRCode.toDataURL(`${window.location.origin}/verify/${participant.certificateId}`, { margin: 1, width: size, color: { dark: "#17211d", light: "#ffffff" } }));
  ctx.drawImage(qr, layout.qr.x * W - size / 2, layout.qr.y * H - size / 2, size, size);
  // Footer: permanent ID + forensic micro-hash
  ctx.font = `600 ${15 * k}px monospace`; ctx.fillStyle = preset?.muted ?? "#55635c";
  ctx.textAlign = "left"; ctx.fillText(`ID ${participant.certificateId}`, 90 * k, H - 22 * k);
  ctx.textAlign = "right"; ctx.font = `${11 * k}px monospace`;
  ctx.fillText(`SHA-256 ${participant.hash}`, W - 90 * k, H - 22 * k);
  if (participant.sample) {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.atan2(H, W)); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.globalAlpha = 0.13; ctx.fillStyle = "#b42318"; ctx.font = `800 ${150 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillText("SAMPLE", 0, -60 * k);
    ctx.font = `700 ${46 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillText("केवल जाँच हेतु · For testing only", 0, 70 * k); ctx.restore();
  }
  if (participant.poweredBy) {
    // Sits on the footer strip outside every border; drops below the ID/hash line if they would collide
    const label = "Powered by CerGeMA · A Mangal Hands Initiative";
    ctx.textAlign = "center"; ctx.font = `600 ${13 * k}px ${FONT_CHOICES.sans.stack}`; ctx.fillStyle = preset?.ink ?? "#17211d";
    ctx.save(); ctx.font = `600 ${15 * k}px monospace`; const idW = ctx.measureText(`ID ${participant.certificateId}`).width; ctx.font = `${11 * k}px monospace`; const hashW = ctx.measureText(`SHA-256 ${participant.hash}`).width; ctx.restore();
    const half = ctx.measureText(label).width / 2, gap = 24 * k;
    const fits = W / 2 - half > 90 * k + idW + gap && W / 2 + half < W - 90 * k - hashW - gap;
    ctx.globalAlpha = 0.85; ctx.fillText(label, W / 2, fits ? H - 22 * k : H - 6 * k); ctx.globalAlpha = 1;
  }
}

export function CertificateRenderer({ participant, template, preview, onPick, sampleDownload }: {
  participant: Participant; template?: CertificateTemplate | null; preview?: boolean; onPick?: (x: number, y: number) => void; sampleDownload?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState("");
  const portrait = template?.orientation === "portrait";
  const layout = template?.layout ?? defaultLayout;

  async function render() {
    const canvas = canvasRef.current; if (!canvas) return;
    setRendering(true); setError("");
    try { await drawCertificate(canvas, participant, template); setRendering(false); }
    catch { setRendering(false); setError("Certificate preview could not be rendered on this device."); }
  }
  useEffect(() => { void render(); }, [participant.certificateId, participant.eventTitle, participant.organizationName, participant.role, participant.roleDetail, participant.nameEnglish, participant.nameLocal, participant.sample, JSON.stringify(template)]);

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
    <div className="relative overflow-hidden rounded-md border bg-muted">
      <canvas ref={canvasRef} onClick={pick} className={`h-auto w-full ${onPick ? "cursor-crosshair" : ""}`} aria-label="Certificate preview" />
      {rendering && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-background/60"><LoaderCircle className="size-7 animate-spin text-primary" /></div>}
    </div>
    {error && <p className="text-sm text-destructive">{error}</p>}
    {sampleDownload && <Button variant="outline" onClick={() => void pdf()} disabled={rendering}><Download />Download sample PDF (free test)</Button>}
    {!preview && <div className="flex flex-wrap gap-2"><Button onClick={() => void pdf()} disabled={rendering}><Download />Download PDF (print, 300 DPI)</Button><Button variant="outline" onClick={png} disabled={rendering}><ImageDown />Save PNG</Button></div>}
  </div>;
}
