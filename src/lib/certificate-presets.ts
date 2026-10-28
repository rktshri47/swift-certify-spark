import { FONT_CHOICES, type PresetTheme } from "./certificate-template";
import { drawFitWrapped } from "./canvas-text";

/** Draws a built-in certificate design directly on the canvas (vector, print-sharp). */
export function drawPreset(ctx: CanvasRenderingContext2D, t: PresetTheme, W: number, H: number, k: number, info: { organizationName: string; heading?: string; subtitle?: string; headingStyle?: { x: number; y: number; scale: number; font?: string | undefined } | undefined; subtitleStyle?: { x: number; y: number; scale: number; font?: string | undefined } | undefined }) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, t.paper[0]); g.addColorStop(1, t.paper[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const m = 46 * k;
  ctx.save();
  if (t.style === "double" || t.style === "crest" || t.style === "silver") {
    ctx.strokeStyle = t.frame; ctx.lineWidth = 14 * k; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
    ctx.strokeStyle = t.accent; ctx.lineWidth = 3 * k; ctx.strokeRect(m + 26 * k, m + 26 * k, W - 2 * m - 52 * k, H - 2 * m - 52 * k);
    // corner ornaments
    for (const [cx, cy] of [[m + 26 * k, m + 26 * k], [W - m - 26 * k, m + 26 * k], [m + 26 * k, H - m - 26 * k], [W - m - 26 * k, H - m - 26 * k]]) {
      ctx.fillStyle = t.accent; ctx.beginPath(); ctx.moveTo(cx!, cy! - 22 * k); ctx.lineTo(cx! + 22 * k, cy!); ctx.lineTo(cx!, cy! + 22 * k); ctx.lineTo(cx! - 22 * k, cy!); ctx.closePath(); ctx.fill();
    }
  } else if (t.style === "band") {
    ctx.fillStyle = t.frame; ctx.fillRect(0, 0, 70 * k, H); ctx.fillRect(W - 70 * k, 0, 70 * k, H);
    ctx.fillStyle = t.accent; ctx.fillRect(70 * k, 0, 8 * k, H); ctx.fillRect(W - 78 * k, 0, 8 * k, H);
    ctx.strokeStyle = t.frame; ctx.lineWidth = 2 * k; ctx.strokeRect(120 * k, m, W - 240 * k, H - 2 * m);
  } else if (t.style === "minimal") {
    ctx.fillStyle = t.accent; ctx.fillRect(0, 0, W, 22 * k); ctx.fillRect(m * 2, H - m * 2, 200 * k, 6 * k);
  } else if (t.style === "heritage") {
    ctx.strokeStyle = t.frame; ctx.lineWidth = 18 * k; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
    ctx.strokeStyle = t.accent; ctx.lineWidth = 4 * k; ctx.strokeRect(m + 22 * k, m + 22 * k, W - 2 * m - 44 * k, H - 2 * m - 44 * k);
    ctx.fillStyle = t.accent;
    const step = 46 * k;
    for (let x = m + 60 * k; x < W - m - 40 * k; x += step) { dot(ctx, x, m + 9 * k, 5 * k); dot(ctx, x, H - m - 9 * k, 5 * k); }
    for (let y = m + 60 * k; y < H - m - 40 * k; y += step) { dot(ctx, m + 9 * k, y, 5 * k); dot(ctx, W - m - 9 * k, y, 5 * k); }
  }
  if (t.style === "crest" || t.style === "double") {
    const cx = W / 2, cy = H * 0.13, r = 52 * k;
    ctx.fillStyle = t.accent; ctx.beginPath();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, rr = i % 2 ? r : r * 1.15; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = t.paper[0]; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  ctx.textAlign = "center"; ctx.fillStyle = t.ink;
  const hs = info.headingStyle, ss = info.subtitleStyle;
  const head = (info.heading?.trim() || t.heading).toUpperCase();
  const h = drawFitWrapped(ctx, head, { weight: "700", size: 92 * k * (hs?.scale ?? 1), min: 40 * k * (hs?.scale ?? 1), stack: FONT_CHOICES[(hs?.font as keyof typeof FONT_CHOICES) ?? t.nameFont].stack, maxW: W * 0.76, maxLines: 2, x: (hs?.x ?? 0.5) * W, y: (hs?.y ?? 0.25) * H, step: 2 * k });
  const dy = h.bottom + h.size * 0.5;
  ctx.fillStyle = t.accent; ctx.fillRect((hs?.x ?? 0.5) * W - 120 * k, dy, 240 * k, 3 * k);
  ctx.fillStyle = t.muted;
  drawFitWrapped(ctx, info.subtitle?.trim() || `${info.organizationName} proudly presents this certificate to`, { weight: "italic", size: 32 * k * (ss?.scale ?? 1), min: 22 * k * (ss?.scale ?? 1), stack: FONT_CHOICES[(ss?.font as keyof typeof FONT_CHOICES) ?? "serif"].stack, maxW: W * 0.72, maxLines: 2, x: (ss?.x ?? 0.5) * W, y: ss ? ss.y * H : Math.max(H * 0.37, dy + 60 * k), step: 2 * k });
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
