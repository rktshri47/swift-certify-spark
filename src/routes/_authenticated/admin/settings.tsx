import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { LoaderCircle, Plus, Save, Trash2, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { getAdminSettings, saveAdminSettings } from "@/lib/platform-admin.functions";
import { LangPickers } from "@/components/LanguagePickers";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({ meta: [{ title: "Platform settings | CerGeMA" }, { name: "description", content: "Manage CerGeMA certificate quotas, credit rates and recharge packs." }, { property: "og:title", content: "CerGeMA Platform Settings" }, { property: "og:description", content: "Manage certificate quotas and credit rates." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SettingsPage,
});

type Pack = { amount_inr: number; credits: number; bonus_label: string };
type S = { free: number; payPerEvent: number; pro: number; enterprise: number; pricePayPerEvent: number; pricePro: number; welcomeCredits: number; souvenirCredits: number; autofillCredits: number; rate: number; packs: Pack[]; languages: string[] };

function Row({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; fmt?: (n: number) => string }) {
  return <div className="mt-6"><div className="flex justify-between text-sm"><label>{label}</label><strong>{fmt ? fmt(value) : value.toLocaleString()}</strong></div><Slider value={[value]} onValueChange={(v) => onChange(v[0] ?? value)} min={min} max={max} step={step} className="mt-3" /></div>;
}

function SettingsPage() {
  const { roles } = useStaffAccess(); const canConfigure = roles.includes("platform_admin");
  const load = useServerFn(getAdminSettings); const save = useServerFn(saveAdminSettings); const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: () => load(), enabled: canConfigure });
  const [s, setS] = useState<S | null>(null); const [saving, setSaving] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => { if (q.data) setS(q.data); }, [q.data]);
  const set = (patch: Partial<S>) => setS((c) => (c ? { ...c, ...patch } : c));
  const setPack = (i: number, patch: Partial<Pack>) => s && set({ packs: s.packs.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  async function submit() { if (!s) return; setSaving(true); setMsg(""); try { await save({ data: s }); await qc.invalidateQueries({ queryKey: ["admin-settings"] }); setMsg("Settings saved."); } catch { setMsg("Settings could not be saved. Check the pack values."); } finally { setSaving(false); } }
  if (!canConfigure) return <main className="max-w-3xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-destructive">Restricted</p><h1 className="mt-1 font-display text-4xl font-semibold">Platform administrator required</h1></main>;
  return <main className="max-w-3xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-4xl font-semibold">Platform settings</h1>
    {!s ? <p className="mt-8 text-sm text-muted-foreground">{q.isError ? "Settings could not be loaded." : "Loading settings…"}</p> : <>
      <section className="mt-8 rounded-md border bg-card p-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><WalletCards /></span><div><h2 className="font-semibold">Free certificates per month, by plan</h2><p className="text-sm text-muted-foreground">Beyond this, each certificate uses 1 credit. Organizers see a warning at 80% and an upgrade message when the limit is reached.</p></div></div>
        <Row label="Free Community" value={s.free} min={0} max={1000} step={10} onChange={(n) => set({ free: n })} />
        <Row label="Pay per Event" value={s.payPerEvent} min={0} max={5000} step={50} onChange={(n) => set({ payPerEvent: n })} />
        <Row label="Institutional Pro" value={s.pro} min={0} max={15000} step={100} onChange={(n) => set({ pro: n })} />
        <Row label="Enterprise" value={s.enterprise} min={0} max={100000} step={500} onChange={(n) => set({ enterprise: n })} />
        <Row label="Credit to INR rate" value={s.rate} min={0.5} max={2} step={0.05} onChange={(n) => set({ rate: n })} fmt={(n) => `₹${n.toFixed(2)}`} />
      </section>
      <section className="mt-6 rounded-md border bg-card p-6"><h2 className="font-semibold">Plan prices</h2><p className="text-sm text-muted-foreground">Shown on the Pricing page and home page. Free is always ₹0; Enterprise is custom.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Pay per event (₹ per event)<Input type="number" min={0} value={s.pricePayPerEvent} onChange={(e) => set({ pricePayPerEvent: Math.max(0, Math.round(Number(e.target.value))) })} /></label>
          <label className="text-sm">Institution Pro (₹ per year)<Input type="number" min={0} value={s.pricePro} onChange={(e) => set({ pricePro: Math.max(0, Math.round(Number(e.target.value))) })} /></label></div>
      </section>
      <section className="mt-6 rounded-md border bg-card p-6"><h2 className="font-semibold">Welcome AI credits</h2><p className="text-sm text-muted-foreground">Added to a person's first workspace only, so they can try the AI tools. Set 0 to stop.</p>
        <label className="mt-4 block max-w-xs text-sm">Credits for a new user<Input type="number" min={0} max={1000} value={s.welcomeCredits} onChange={(e) => set({ welcomeCredits: Math.min(1000, Math.max(0, Math.round(Number(e.target.value)))) })} /></label>
      </section>
      <section className="mt-6 rounded-md border bg-card p-6"><h2 className="font-semibold">Abstracts &amp; souvenir credits</h2><p className="text-sm text-muted-foreground">Taken from the organizer's wallet. Authors never pay.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Auto-fill from Word/PDF (credits per file)<Input type="number" min={0} max={1000} value={s.autofillCredits} onChange={(e) => set({ autofillCredits: Math.max(0, Math.round(Number(e.target.value))) })} /></label>
          <label className="text-sm">Souvenir book (credits per abstract, charged once)<Input type="number" min={0} max={1000} value={s.souvenirCredits} onChange={(e) => set({ souvenirCredits: Math.max(0, Math.round(Number(e.target.value))) })} /></label></div>
      </section>
      <section className="mt-6 rounded-md border bg-card p-6"><h2 className="font-semibold">Default languages</h2><p className="mb-4 text-sm text-muted-foreground">Used for event descriptions and the AI writer everywhere, unless an organization picks its own.</p><LangPickers value={s.languages} onChange={(v) => set({ languages: v })} /></section>
      <section className="mt-6 rounded-md border bg-card p-6"><h2 className="font-semibold">Recharge packs</h2><div className="mt-4 space-y-3">{s.packs.map((p, i) => <div key={i} className="grid grid-cols-[1fr_1fr_1.3fr_auto] items-end gap-2"><label className="text-xs">Price ₹<Input type="number" value={p.amount_inr} onChange={(e) => setPack(i, { amount_inr: Number(e.target.value) })} /></label><label className="text-xs">Credits<Input type="number" value={p.credits} onChange={(e) => setPack(i, { credits: Number(e.target.value) })} /></label><label className="text-xs">Label<Input value={p.bonus_label} maxLength={40} onChange={(e) => setPack(i, { bonus_label: e.target.value })} /></label><Button variant="ghost" size="icon" aria-label="Remove pack" disabled={s.packs.length <= 1} onClick={() => set({ packs: s.packs.filter((_, j) => j !== i) })}><Trash2 /></Button></div>)}</div>
        <Button variant="outline" className="mt-3" disabled={s.packs.length >= 6} onClick={() => set({ packs: [...s.packs, { amount_inr: 100, credits: 100, bonus_label: "" }] })}><Plus />Add pack</Button></section>
      <Button className="mt-6" disabled={saving} onClick={() => void submit()}>{saving ? <LoaderCircle className="animate-spin" /> : <Save />}Save changes</Button>{msg && <p role="status" className="mt-3 text-sm text-muted-foreground">{msg}</p>}
    </>}</main>;
}
