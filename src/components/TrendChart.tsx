import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendPoint } from "@/lib/org-trend";

export type Series = { key: "registered" | "attended" | "collected"; label: string; color: string };
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function TrendChart({ points, series, money }: { points: TrendPoint[]; series: Series[]; money: boolean }) {
  const show = (n: number) => `${money ? "₹" : ""}${n.toLocaleString("en-IN")}`;
  const axis = { fontSize: 12, fill: "var(--muted-foreground)" };
  return <ResponsiveContainer width="100%" height={300}><AreaChart data={points} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
    <defs>{series.map((s) => <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={0.32}/><stop offset="100%" stopColor={s.color} stopOpacity={0.02}/></linearGradient>)}</defs>
    <CartesianGrid vertical={false} stroke="var(--border)"/>
    <XAxis dataKey="day" tickFormatter={short} tick={axis} tickLine={false} axisLine={false} minTickGap={36} tickMargin={10}/>
    <YAxis allowDecimals={false} tickFormatter={show} tick={axis} tickLine={false} axisLine={false} width={money ? 68 : 40}/>
    <Tooltip cursor={{ stroke: "var(--primary)", strokeDasharray: "4 4" }} content={({ active, payload, label }) => active && payload?.length ? <div className="rounded-xl border bg-popover px-3.5 py-2.5 text-sm text-popover-foreground shadow-xl"><p className="mb-1.5 text-xs text-muted-foreground">{short(String(label))}</p>{payload.map((p) => <p key={String(p.dataKey)} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: p.color }}/>{p.name}<span className="ml-auto pl-4 font-semibold tabular-nums">{show(Number(p.value))}</span></p>)}</div> : null}/>
    {series.map((s) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5} fill={`url(#fill-${s.key})`} activeDot={{ r: 5, strokeWidth: 3, stroke: "var(--card)" }} animationDuration={900}/>)}
  </AreaChart></ResponsiveContainer>;
}
