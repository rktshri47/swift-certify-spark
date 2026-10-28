/** Splits text into lines that fit maxW using the ctx's current font. Honours manual line breaks. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (line && ctx.measureText(test).width > maxW) { out.push(line); line = w; } else line = test;
    }
    out.push(line);
  }
  return out;
}

/**
 * Picks the largest font size (down to min) where text fits in maxLines lines of maxW, then draws it centered
 * vertically around y on the first line. Returns { size, lines, bottom } for following decorations.
 */
export function drawFitWrapped(ctx: CanvasRenderingContext2D, text: string, opts: { weight: string; size: number; min: number; stack: string; maxW: number; maxLines: number; x: number; y: number; lineHeight?: number; step?: number }) {
  const lh = opts.lineHeight ?? 1.2, step = opts.step ?? 2;
  let s = opts.size, lines: string[] = [];
  for (; s >= opts.min; s -= step) {
    ctx.font = `${opts.weight} ${s}px ${opts.stack}`;
    lines = wrapLines(ctx, text, opts.maxW);
    if (lines.length <= opts.maxLines && lines.every((l) => ctx.measureText(l).width <= opts.maxW)) break;
  }
  if (s < opts.min) { s = opts.min; ctx.font = `${opts.weight} ${s}px ${opts.stack}`; lines = wrapLines(ctx, text, opts.maxW); }
  lines.forEach((l, i) => ctx.fillText(l, opts.x, opts.y + i * s * lh));
  const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
  return { size: s, lines, bottom: opts.y + (lines.length - 1) * s * lh, widest };
}
