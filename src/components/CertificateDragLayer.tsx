import { useEffect, useRef, useState } from "react";
import { Move } from "lucide-react";

export type DragItem = { key: string; label: string; x: number; y: number; w: number; h: number; anchor: "center" | "baseline" };

const SNAP = 0.012;

/** Transparent layer over the certificate preview: drag boxes to move items, arrow keys to nudge. */
export function CertificateDragLayer({ items, selected, onSelect, onMove, onDeselect }: {
  items: DragItem[]; selected: string; onSelect: (key: string) => void; onMove: (key: string, x: number, y: number) => void; onDeselect?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ key: string; dx: number; dy: number; x: number; y: number } | null>(null);

  function rel(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }
  const clamp = (v: number) => Math.min(0.98, Math.max(0.02, v));
  const snap = (v: number) => (Math.abs(v - 0.5) < SNAP ? 0.5 : v);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (t?.isContentEditable) return;
      if (e.key === "Escape" && selected) { onDeselect?.(); return; }
      const it = items.find((i) => i.key === selected); if (!it) return;
      const step = e.shiftKey ? 0.02 : 0.004;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d || !ref.current?.matches(":hover, :focus-within")) return;
      e.preventDefault(); onMove(it.key, clamp(it.x + d[0]!), clamp(it.y + d[1]!));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, selected, onMove, onDeselect]);

  return <div ref={ref} className="absolute inset-0 touch-none select-none" tabIndex={-1}
    onPointerDown={(e) => { if (e.target === e.currentTarget) onDeselect?.(); }}>
    {drag && drag.x === 0.5 && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-primary" />}
    {items.map((it) => {
      const live = drag?.key === it.key ? drag : null;
      const x = live ? live.x : it.x, y = live ? live.y : it.y;
      const top = it.anchor === "baseline" ? y - it.h * 0.8 : y - it.h / 2;
      const on = selected === it.key;
      return <div key={it.key} role="button" aria-label={`Move ${it.label}`}
        className={`absolute cursor-grab rounded-sm border-2 border-dashed transition-colors active:cursor-grabbing ${on ? "border-primary bg-primary/10" : "border-transparent hover:border-primary/60"}`}
        style={{ left: `${(x - it.w / 2) * 100}%`, top: `${top * 100}%`, width: `${it.w * 100}%`, height: `${it.h * 100}%` }}
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); onSelect(it.key); const p = rel(e); setDrag({ key: it.key, dx: p.x - it.x, dy: p.y - it.y, x: it.x, y: it.y }); }}
        onPointerMove={(e) => { if (drag?.key !== it.key) return; const p = rel(e); setDrag({ ...drag, x: snap(clamp(p.x - drag.dx)), y: clamp(p.y - drag.dy) }); }}
        onPointerUp={() => { if (drag?.key === it.key) { onMove(it.key, drag.x, drag.y); setDrag(null); } }}>
        {(on || live) && <span className="absolute -top-6 left-0 flex items-center gap-1 whitespace-nowrap rounded-sm bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground"><Move className="size-3" />{it.label}</span>}
      </div>;
    })}
  </div>;
}
