import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { CENTRED, type PictureFit } from "@/lib/picture-fit";

/** Move and zoom a picture inside its frame. Only the position is saved; the picture itself is never changed. */
export function PictureFitControls({ value, onChange }: { value: PictureFit; onChange: (v: PictureFit) => void }) {
  const row = (key: keyof PictureFit, label: string, min: number, max: number) => <div className="space-y-1.5"><Label>{label}</Label>
    <Slider aria-label={label} min={min} max={max} step={0.01} value={[value[key]]} onValueChange={(v) => onChange({ ...value, [key]: v[0] ?? value[key] })} /></div>;
  return <div className="space-y-3 rounded-2xl border p-3">
    <div className="flex items-center"><p className="mr-auto text-sm font-semibold">Picture position</p><Button type="button" size="sm" variant="ghost" onClick={() => onChange(CENTRED)}>Reset</Button></div>
    {row("zoom", "Zoom", 1, 3)}{row("x", "Left – right", 0, 1)}{row("y", "Up – down", 0, 1)}
  </div>;
}

/** The real size of a picture in pixels, once it has loaded. */
export function usePictureSize(url: string | null | undefined) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    setSize(null); if (!url) return;
    let live = true; const img = new Image();
    img.onload = () => { if (live) setSize({ width: img.naturalWidth, height: img.naturalHeight }); };
    img.src = url;
    return () => { live = false; };
  }, [url]);
  return size;
}
