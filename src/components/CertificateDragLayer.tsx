import { useEffect, useRef, useState } from "react";
import { Move } from "@/components/icons";

export type DragItem = { key: string; label: string; x: number; y: number; w: number; h: number; anchor: "center" | "baseline" };

const SNAP = 0.012;
/** How far a finger (or mouse) must travel before a press counts as a drag, so a stray touch never shifts anything. */
const DRAG_START = { touch: 20, mouse: 6 };

/**
 * Transparent layer over the certificate preview. A tap only selects an item. Items move only while `movable`
 * is on, and then only after a deliberate drag; otherwise the page scrolls normally under the finger.
 */
export function CertificateDragLayer({ items, selected, movable, onSelect, onMove, onDeselect }: {
  items: DragItem[]; selected: string; movable: boolean; onSelect: (key: string) => void; onMove: (key: string, x: number, y: number) => void; onDeselect?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<{ key: string; cx: number; cy: number; dx: number; dy: number } | null>(null);
  const [drag, setDrag] = useState<{ key: string; x: number; y: number } | null>(null);

  function rel(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }
  const clamp = (v: number) => Math.min(0.98, Math.max(0.02, v));
  const snap = (v: number) => (Math.abs(v - 0.5) < SNAP ? 0.5 : v);

  useEffect(() => { if (!movable) { press.current = null; setDrag(null); } }, [movable]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (t?.isContentEditable) return;
      if (e.key === "Escape" && selected) { onDeselect?.(); return; }
      if (!movable) return;
      const it = items.find((i) => i.key === selected); if (!it) return;
      const step = e.shiftKey ? 0.02 : 0.004;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d || !ref.current?.matches(":hover, :focus-within")) return;
      e.preventDefault(); onMove(it.key, clamp(it.x + d[0]!), clamp(it.y + d[1]!));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, selected, movable, onMove, onDeselect]);

  return <div ref={ref} className={`absolute inset-0 select-none ${movable ? "touch-none" : ""}`} tabIndex={-1}
    onClick={(e) => { if (e.target === e.currentTarget) onDeselect?.(); }}>
    {drag && drag.x === 0.5 && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-primary" />}
    {items.map((it) => {
      const live = drag?.key === it.key ? drag : null;
      const x = live ? live.x : it.x, y = live ? live.y : it.y;
      const top = it.anchor === "baseline" ? y - it.h * 0.8 : y - it.h / 2;
      const on = selected === it.key;
      return <div key={it.key} role="button" aria-label={`${movable ? "Move" : "Edit"} ${it.label}`}
        className={`absolute rounded-sm border-2 transition-colors ${movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${on ? "border-primary bg-primary/5 shadow-sm" : "border-dashed border-transparent hover:border-primary/60"}`}
        style={{ left: `${(x - it.w / 2) * 100}%`, top: `${top * 100}%`, width: `${it.w * 100}%`, height: `${it.h * 100}%` }}
        onClick={(e) => { e.stopPropagation(); onSelect(it.key); }}
        onPointerDown={(e) => { if (!movable) return; e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const p = rel(e); press.current = { key: it.key, cx: e.clientX, cy: e.clientY, dx: p.x - it.x, dy: p.y - it.y }; }}
        onPointerMove={(e) => {
          const s = press.current; if (!s || s.key !== it.key) return;
          if (!live && Math.hypot(e.clientX - s.cx, e.clientY - s.cy) < (e.pointerType === "mouse" ? DRAG_START.mouse : DRAG_START.touch)) return;
          const p = rel(e); setDrag({ key: it.key, x: snap(clamp(p.x - s.dx)), y: clamp(p.y - s.dy) });
        }}
        onPointerUp={() => { if (live) onMove(it.key, live.x, live.y); press.current = null; setDrag(null); }}
        onPointerCancel={() => { press.current = null; setDrag(null); }}>
        {on && ["-left-1 -top-1", "-right-1 -top-1", "-bottom-1 -left-1", "-bottom-1 -right-1"].map((c) => <span key={c} className={`pointer-events-none absolute size-2 rounded-full border border-primary bg-background ${c}`} />)}
        {(on || live) && <span className="absolute -top-6 left-0 flex items-center gap-1 whitespace-nowrap rounded-sm bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">{movable && <Move className="size-3" />}{it.label}</span>}
      </div>;
    })}
  </div>;
}
