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
  useEffect(() => { if (!file) return setImg(null); const url = URL.createObjectURL(file); const i = new Image(); i.onload = () => setImg(i); i.src = url; return () => URL.revokeObjectURL(url); }, [file]);
  useEffect(() => {
    const c = canvas.current; if (!c || !img) return;
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height); const p = d.data;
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
  }, [img, level, ink]);
  function done() { canvas.current?.toBlob((b) => b && onDone(new File([b], "signature.png", { type: "image/png" })), "image/png"); }
  return <Dialog open={!!file} onOpenChange={(o) => !o && onCancel()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Clean signature</DialogTitle></DialogHeader>
      <div className="rounded-md border bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-2"><canvas ref={canvas} className="mx-auto max-h-64 w-full object-contain" /></div>
      <div className="space-y-2"><Label>Background removal: {level}</Label><Slider min={10} max={95} step={1} value={[level]} onValueChange={(v) => setLevel(v[0] ?? 55)} /></div>
      <div className="flex gap-2">{(["original", "black", "navy"] as const).map((k) => <Button key={k} type="button" size="sm" variant={ink === k ? "default" : "outline"} onClick={() => setInk(k)}>{k === "original" ? "Original ink" : k === "black" ? "Black" : "Navy blue"}</Button>)}</div>
      <div className="flex gap-2"><Button type="button" onClick={done}>Use cleaned signature</Button><Button type="button" variant="ghost" onClick={() => file && onDone(file)}>Use original</Button></div>
    </DialogContent>
  </Dialog>;
}
