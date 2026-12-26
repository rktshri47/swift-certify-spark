import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const inks = { original: null, black: [17, 17, 17], navy: [20, 40, 110] } as const;

/** Removes paper background from a signature photo in the browser and returns a transparent PNG. */
export function SignatureCleaner({ file, onDone, onCancel }: { file: File | null; onDone: (png: File) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [level, setLevel] = useState(55); const [ink, setInk] = useState<keyof typeof inks>("black");
  const [auto, setAuto] = useState(true); const [crop, setCrop] = useState({ t: 0, b: 0, l: 0, r: 0 });
  useEffect(() => { setCrop({ t: 0, b: 0, l: 0, r: 0 }); setAuto(true); }, [file]);
  useEffect(() => { if (!file) return setImg(null); const url = URL.createObjectURL(file); const i = new Image(); i.onload = () => setImg(i); i.src = url; return () => URL.revokeObjectURL(url); }, [file]);
  useEffect(() => {
    const c = canvas.current; if (!c || !img) return;
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const W = Math.round(img.width * scale), H = Math.round(img.height * scale);
    const work = document.createElement("canvas"); work.width = W; work.height = H;
    const ctx = work.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H); const p = d.data;
    // Estimate paper brightness from the brightest 10% to counter shadows / yellow cast.
    const hist = new Array(256).fill(0) as number[]; const lum = new Uint8Array(p.length / 4);
    for (let i = 0; i < lum.length; i++) { const l = Math.round(0.299 * p[i * 4]! + 0.587 * p[i * 4 + 1]! + 0.114 * p[i * 4 + 2]!); lum[i] = l; hist[l]!++; }
    let acc = 0, paper = 255; for (let v = 255; v >= 0; v--) { acc += hist[v]!; if (acc > lum.length * 0.1) { paper = v; break; } }
    const cut = paper * (1 - level / 200), soft = paper * 0.08 + 4;
    const color = inks[ink];
    for (let i = 0; i < lum.length; i++) {
      const a = Math.max(0, Math.min(1, (cut - lum[i]!) / soft + 0.5));
      if (color) { p[i * 4] = color[0]; p[i * 4 + 1] = color[1]; p[i * 4 + 2] = color[2]; }
      p[i * 4 + 3] = Math.round(a * 255);
    }
    ctx.putImageData(d, 0, 0);
    // Crop: manual edges, optionally tightened to the ink itself.
    let x0 = Math.round(W * crop.l / 100), x1 = Math.round(W * (1 - crop.r / 100)), y0 = Math.round(H * crop.t / 100), y1 = Math.round(H * (1 - crop.b / 100));
    if (auto) {
      let ax0 = x1, ax1 = x0, ay0 = y1, ay1 = y0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (p[(y * W + x) * 4 + 3]! > 60) { if (x < ax0) ax0 = x; if (x > ax1) ax1 = x; if (y < ay0) ay0 = y; if (y > ay1) ay1 = y; }
      if (ax1 > ax0 && ay1 > ay0) { const pad = Math.round(Math.max(W, H) * 0.02); x0 = Math.max(x0, ax0 - pad); x1 = Math.min(x1, ax1 + pad); y0 = Math.max(y0, ay0 - pad); y1 = Math.min(y1, ay1 + pad); }
    }
    const cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
    c.width = cw; c.height = ch; c.getContext("2d")!.drawImage(work, x0, y0, cw, ch, 0, 0, cw, ch);
  }, [img, level, ink, auto, crop]);
  function done() { canvas.current?.toBlob((b) => b && onDone(new File([b], "signature.png", { type: "image/png" })), "image/png"); }
  return <Dialog open={!!file} onOpenChange={(o) => !o && onCancel()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Clean & crop signature</DialogTitle></DialogHeader>
      <div className="rounded-md border bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-2"><canvas ref={canvas} className="mx-auto max-h-64 w-full object-contain" /></div>
      <div className="space-y-2"><Label>Background removal: {level}</Label><Slider min={10} max={95} step={1} value={[level]} onValueChange={(v) => setLevel(v[0] ?? 55)} /></div>
      <div className="flex gap-2">{(["original", "black", "navy"] as const).map((k) => <Button key={k} type="button" size="sm" variant={ink === k ? "default" : "outline"} onClick={() => setInk(k)}>{k === "original" ? "Original ink" : k === "black" ? "Black" : "Navy blue"}</Button>)}</div>
      <div className="space-y-2 rounded-2xl border p-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Trim empty space around the signature automatically</label>
        <p className="text-xs text-muted-foreground">Crop from each side:</p>
        <div className="grid grid-cols-2 gap-3">{([["t", "Top"], ["b", "Bottom"], ["l", "Left"], ["r", "Right"]] as const).map(([k, lab]) => <div key={k} className="space-y-1"><Label className="text-xs">{lab}: {crop[k]}%</Label><Slider min={0} max={45} step={1} value={[crop[k]]} onValueChange={(v) => setCrop((c) => ({ ...c, [k]: v[0] ?? 0 }))} /></div>)}</div>
      </div>
      <div className="flex gap-2"><Button type="button" onClick={done}>Use this signature</Button><Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button></div>
    </DialogContent>
  </Dialog>;
}
