import { useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { lazyPanel } from "@/components/lazy-panel";
import { trendTotals, type TrendPoint } from "@/lib/org-trend";
import type { Series } from "@/components/TrendChart";

const TrendChart = lazyPanel(() => import("@/components/TrendChart").then((m) => m.TrendChart));
const RANGES = [{ id: 7, label: "Week" }, { id: 30, label: "Month" }, { id: 90, label: "Quarter" }] as const;
const PEOPLE: Series[] = [{ key: "registered", label: "Registered", color: "var(--primary)" }, { key: "attended", label: "Attended", color: "var(--chart-sky)" }];
const MONEY: Series[] = [{ key: "collected", label: "Collected", color: "var(--primary)" }];
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Segmented control whose white thumb slides between choices. */
function Segments<T extends string | number>({ id, label, items, value, onChange }: { id: string; label: string; items: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return <div role="group" aria-label={label} className="inline-flex rounded-full bg-muted p-1">{items.map((r) => <button key={r.id} type="button" aria-pressed={value === r.id} onClick={() => onChange(r.id)} className={`relative rounded-full px-4 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${value === r.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
    {value === r.id && <motion.span layoutId={id} className="absolute inset-0 rounded-full bg-card shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 36 }}/>}<span className="relative">{r.label}</span></button>)}</div>;
}

/** People and payments over time, from real registrations, check-ins and received fees. */
export function TrendPanel({ points, money }: { points: TrendPoint[]; money: boolean }) {
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const [view, setView] = useState<"people" | "payments">("people");
  const pay = money && view === "payments";
  const shown = points.slice(-range); const t = trendTotals(shown);
  const series = pay ? MONEY : PEOPLE;
  const first = shown[0]; const last = shown.at(-1);
  return <MotionConfig reducedMotion="user"><section aria-label="Activity over time">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><Segments id="trend-range" label="Period" items={RANGES} value={range} onChange={setRange}/>
      {money && <Segments id="trend-view" label="Show" items={[{ id: "people", label: "People" }, { id: "payments", label: "Payments" }] as const} value={view} onChange={setView}/>}</div>
    <div className="rounded-2xl border bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{pay ? "Payments received" : "Registrations and attendance"}</h2>
        <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">{series.map((s) => <span key={s.key} className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: s.color }}/>{s.label} <b className="font-semibold text-foreground">{pay ? "₹" : ""}{t[s.key].toLocaleString("en-IN")}</b></span>)}</p></div>
        {first && last && <p className="text-sm text-muted-foreground">{day(first.day)} – {day(last.day)}</p>}</div>
      {series.every((s) => t[s.key] === 0) ? <p className="grid h-[300px] place-items-center text-sm text-muted-foreground">{pay ? "No payments in this period." : "No registrations in this period."}</p> : <TrendChart points={shown} series={series} money={pay}/>}
    </div>
  </section></MotionConfig>;
}
