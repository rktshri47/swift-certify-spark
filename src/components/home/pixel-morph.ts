/** Turns one pixel picture into the next: the same squares slide to their new places and change colour on the way. */

/** Every picture is drawn on this grid; phones use squares twice as wide, so a quarter as many. */
const COLS = 200, ROWS = 150;
/** Share of a change by which the last square sets off after the first. */
const SPREAD = 0.4;
/** Phones swap their large squares for the full picture within this share of a change. */
const SETTLE = 0.14;

type Cells = { x: Uint8Array; y: Uint8Array; rgb: Uint8Array; n: number };
type Change = { from: Cells; to: Cells; a: Uint16Array; b: Uint16Array; late: Float32Array };

const clamp = (v: number) => Math.min(1, Math.max(0, v));

function readCells(img: HTMLImageElement, size: number): Cells {
  const c = document.createElement("canvas"); c.width = COLS; c.height = ROWS;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, COLS, ROWS);
  const d = g.getImageData(0, 0, COLS, ROWS).data, x: number[] = [], y: number[] = [], rgb: number[] = [];
  for (let r = 0; r < ROWS; r += size) for (let q = 0; q < COLS; q += size) {
    // A large square is there when at least half of it is; it takes the colour of its first drawn part.
    let first = -1, drawn = 0;
    for (let i = 0; i < size * size; i++) { const at = ((r + Math.floor(i / size)) * COLS + q + (i % size)) * 4; if (d[at + 3]! > 127) { drawn++; if (first < 0) first = at; } }
    if (drawn * 2 >= size * size) { x.push(q); y.push(r); rgb.push(d[first]!, d[first + 1]!, d[first + 2]!); }
  }
  return { x: Uint8Array.from(x), y: Uint8Array.from(y), rgb: Uint8Array.from(rgb), n: x.length };
}

/** Squares ordered in upright strips, then downwards, so neighbours travel together. */
function strips({ x, y, n }: Cells) {
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => x[i]! - x[j]! || y[i]! - y[j]!), wide = Math.ceil(n / 36), out: number[] = [];
  for (let s = 0; s < n; s += wide) out.push(...order.slice(s, s + wide).sort((i, j) => y[i]! - y[j]! || x[i]! - x[j]!));
  return out;
}

function pair(from: Cells, to: Cells): Change {
  const n = Math.max(from.n, to.n), p = strips(from), q = strips(to), a = new Uint16Array(n), b = new Uint16Array(n), late = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = p[Math.floor((i * from.n) / n)]!; b[i] = q[Math.floor((i * to.n) / n)]!; late[i] = (((i * 2654435761) >>> 0) / 4294967296) * SPREAD; }
  return { from, to, a, b, late };
}

/** `draw(at)` paints the moment `at`: 0 is the first picture, 1 the second, 1.5 halfway to the third. The same moment always looks the same, so scrolling back simply plays it backwards. */
export async function createPixelMorph(canvas: HTMLCanvasElement, sources: readonly string[], size: 1 | 2) {
  const imgs = await Promise.all(sources.map(async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; }));
  const cells = imgs.map((i) => readCells(i, size)), changes = cells.slice(1).map((c, i) => pair(cells[i]!, c));
  const g = canvas.getContext("2d")!;
  let unit = 0, buf: ImageData | null = null, px = new Uint32Array(0), last = NaN;

  const picture = (i: number, alpha: number) => { g.globalAlpha = alpha; g.imageSmoothingEnabled = false; g.drawImage(imgs[i]!, 0, 0, canvas.width, canvas.height); g.globalAlpha = 1; };

  function draw(at: number) {
    if (!buf || at === last) return;
    last = at;
    const i = Math.min(changes.length - 1, Math.floor(at)), t = clamp(at - i);
    if (t === 0 || t === 1) { g.clearRect(0, 0, canvas.width, canvas.height); picture(i + t, 1); return; }
    const { from, to, a, b, late } = changes[i]!, side = unit * size, W = canvas.width, H = canvas.height;
    const full = size === 1 ? 0 : clamp(1 - Math.min(t, 1 - t) / SETTLE), solid = Math.round(255 * clamp(2 - 2 * full)) << 24;
    px.fill(0);
    for (let k = 0; k < a.length; k++) {
      const u = clamp((t - late[k]!) / (1 - SPREAD)), e = u * u * (3 - 2 * u), s = a[k]!, d = b[k]!;
      const x = Math.round((from.x[s]! + (to.x[d]! - from.x[s]!) * e) * unit), y = Math.round((from.y[s]! + (to.y[d]! - from.y[s]!) * e) * unit);
      const p = s * 3, q = d * 3, A = from.rgb, B = to.rgb;
      const colour = solid | ((A[p + 2]! + (B[q + 2]! - A[p + 2]!) * e) << 16) | ((A[p + 1]! + (B[q + 1]! - A[p + 1]!) * e) << 8) | (A[p]! + (B[q]! - A[p]!) * e);
      const right = Math.min(W, x + side), end = Math.min(H, y + side);
      for (let r = y; r < end; r++) for (let o = r * W + x, stop = r * W + right; o < stop; o++) px[o] = colour;
    }
    g.putImageData(buf, 0, 0);
    if (full > 0) picture(t < 0.5 ? i : i + 1, clamp(full * 2));
  }

  /** Whole screen pixels per square keep every edge sharp and leave no gaps. */
  function fit(width: number) {
    const next = Math.max(1, Math.round((width * Math.min(window.devicePixelRatio || 1, 2)) / COLS));
    if (next === unit) return;
    unit = next; canvas.width = COLS * unit; canvas.height = ROWS * unit;
    buf = g.createImageData(canvas.width, canvas.height); px = new Uint32Array(buf.data.buffer);
    const again = last; last = NaN; if (!Number.isNaN(again)) draw(again);
  }

  return { draw, fit };
}
