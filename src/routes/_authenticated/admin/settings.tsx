import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Coins, IndianRupee, Languages, Layers, LoaderCircle, Package, Plus, Save, Settings2, Trash2, WalletCards } from "@/components/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { getAdminSettings, saveAdminSettings } from "@/lib/platform-admin.functions";
import { LangPickers } from "@/components/LanguagePickers";
import { PlatformAiStatus } from "@/components/PlatformAiStatus";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({ meta: [{ title: "Platform settings | CerGeMA" }, { name: "description", content: "Manage CerGeMA certificate quotas, credit rates and recharge packs." }, { property: "og:title", content: "CerGeMA Platform Settings" }, { property: "og:description", content: "Manage certificate quotas and credit rates." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SettingsPage,
});

type Pack = { amount_inr: number; credits: number; bonus_label: string };
type S = { free: number; payPerEvent: number; conferencePro: number; pro: number; enterprise: number; pricePayPerEvent: number; priceConferencePro: number; pricePro: number; welcomeCredits: number; souvenirCredits: number; autofillCredits: number; coverCredits: number; rate: number; packs: Pack[]; languages: string[]; gatewayFee: number; serviceFee: number; certCredits: number };
type Tab = "plans" | "credits" | "languages";

const int = (v: string, max = 1_000_000) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));

function Section({ icon: Icon, title, desc, children }: { icon: typeof WalletCards; title: string; desc: string; children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
    <header className="flex items-start gap-3 border-b bg-muted/40 px-5 py-4"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span><div><h2 className="font-semibold">{title}</h2><p className="text-sm text-muted-foreground">{desc}</p></div></header>
    <div className="p-5">{children}</div>
  </section>;
}

function Field({ label, hint, prefix, suffix, value, onChange, max }: { label: string; hint?: string; prefix?: string; suffix?: string; value: number; onChange: (n: number) => void; max?: number }) {
  return <label className="block text-sm"><span className="font-medium">{label}</span>
    <div className="mt-1.5 flex items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring">
      {prefix && <span className="pl-3 text-muted-foreground">{prefix}</span>}
      <Input type="number" min={0} max={max} value={value} onChange={(e) => onChange(int(e.target.value, max))} className="border-0 shadow-none focus-visible:ring-0" />
      {suffix && <span className="whitespace-nowrap pr-3 text-xs text-muted-foreground">{suffix}</span>}
    </div>{hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}</label>;
}

function Pct({ label, hint, value, max, onChange }: { label: string; hint: string; value: number; max: number; onChange: (n: number) => void }) {
  return <label className="block text-sm"><span className="font-medium">{label}</span>
    <div className="mt-1.5 flex items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring">
      <Input type="number" step="0.01" min={0} max={max} value={value} onChange={(e) => onChange(Math.min(max, Math.max(0, Math.round((Number(e.target.value) || 0) * 100) / 100)))} className="border-0 shadow-none focus-visible:ring-0" />
      <span className="pr-3 text-xs text-muted-foreground">%</span>
    </div><span className="mt-1 block text-xs text-muted-foreground">{hint}</span></label>;
}

function QuotaRow({ label, badge, period = "month", value, max, step, onChange }: { label: string; badge: string; period?: "month" | "event"; value: number; max: number; step: number; onChange: (n: number) => void }) {
  return <div className="grid items-center gap-3 border-b py-4 last:border-0 sm:grid-cols-[180px_1fr_140px]">
    <div><p className="font-medium">{label}</p><span className="text-xs text-muted-foreground">{badge}</span></div>
    <Slider value={[Math.min(value, max)]} onValueChange={(v) => onChange(v[0] ?? value)} min={0} max={max} step={step} />
    <div className="flex items-center rounded-md border bg-background"><Input aria-label={`${label} certificate allowance`} type="number" min={0} value={value} onChange={(e) => onChange(int(e.target.value))} className="border-0 text-right shadow-none focus-visible:ring-0" /><span className="shrink-0 pr-3 text-xs text-muted-foreground">{period === "event" ? "/event" : "/mo"}</span></div>
  </div>;
}

function SettingsPage() {
  const { roles } = useStaffAccess(); const canConfigure = roles.includes("platform_admin");
  const load = useServerFn(getAdminSettings); const save = useServerFn(saveAdminSettings); const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: () => load(), enabled: canConfigure });
  const [s, setS] = useState<S | null>(null); const [saving, setSaving] = useState(false); const [tab, setTab] = useState<Tab>("plans");
  useEffect(() => { if (q.data) setS(q.data); }, [q.data]);
  const dirty = !!s && !!q.data && JSON.stringify(s) !== JSON.stringify(q.data);
  const set = (patch: Partial<S>) => setS((c) => (c ? { ...c, ...patch } : c));
  const setPack = (i: number, patch: Partial<Pack>) => s && set({ packs: s.packs.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  async function submit() { if (!s) return; setSaving(true); try { await save({ data: s }); await qc.invalidateQueries({ queryKey: ["admin-settings"] }); toast.success("Settings saved"); } catch { toast.error("Settings could not be saved. Check the pack values."); } finally { setSaving(false); } }

  if (!canConfigure) return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8"><p className="text-sm font-semibold uppercase text-destructive">Restricted</p><h1 className="mt-1 font-display text-4xl font-semibold">Platform administrator required</h1></main>;

  const tabs: { id: Tab; label: string; icon: typeof WalletCards }[] = [{ id: "plans", label: "Plans & limits", icon: Layers }, { id: "credits", label: "Credits & recharge", icon: Coins }, { id: "languages", label: "Languages", icon: Languages }];

  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-32 sm:px-6 lg:px-8 lg:pt-8">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-6">
      <div><p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary"><Settings2 className="size-3.5" />Platform governance</p><h1 className="mt-1 font-display text-3xl font-semibold md:text-4xl">Platform settings</h1><p className="mt-1 text-sm text-muted-foreground">Plan limits, prices, credits and languages for the whole platform.</p></div>
      <Button disabled={saving || !dirty} onClick={() => void submit()}>{saving ? <LoaderCircle className="animate-spin" /> : <Save />}Save changes</Button>
    </div>
    {!s ? <p className="mt-8 text-sm text-muted-foreground">{q.isError ? "Settings could not be loaded." : "Loading settings…"}</p> : <>
      <nav className="mt-6 grid grid-cols-3 gap-1 rounded-lg border bg-muted/40 p-1" role="tablist">
        {tabs.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-xs font-medium transition-colors sm:flex-row sm:gap-2 sm:px-4 sm:text-sm ${tab === t.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}><t.icon className="size-4 shrink-0" /><span className="truncate sm:hidden">{t.label.split(" ")[0]}</span><span className="hidden truncate sm:inline">{t.label}</span></button>)}
      </nav>
      <div className="mt-6 space-y-6">
        {tab === "plans" && <>
          <Section icon={WalletCards} title="Included certificate allowances" desc="Event passes include a total for one event, with no monthly reset. Other plans share a monthly allowance. Beyond this, each certificate uses the credits set in Credits & recharge. Organizers see a warning at 80% and an upgrade message at the limit.">
            <QuotaRow label="Free · Certificate Lite" badge="Shared monthly allowance" value={s.free} max={1000} step={10} onChange={(n) => set({ free: n })} />
            <QuotaRow label="Standard Event Pass" badge="Total for one event" period="event" value={s.payPerEvent} max={5000} step={50} onChange={(n) => set({ payPerEvent: n })} />
            <QuotaRow label="Conference Pro Pass" badge="Total for one event" period="event" value={s.conferencePro} max={10000} step={50} onChange={(n) => set({ conferencePro: n })} />
            <QuotaRow label="Institutional Pro" badge="Monthly allowance · yearly plan" value={s.pro} max={15000} step={100} onChange={(n) => set({ pro: n })} />
            <QuotaRow label="Enterprise" badge="Shared monthly allowance" value={s.enterprise} max={100000} step={500} onChange={(n) => set({ enterprise: n })} />
          </Section>
          <Section icon={IndianRupee} title="Plan prices" desc="Shown on the Pricing and home pages. Free is always ₹0; Enterprise is custom.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Standard Event Pass" prefix="₹" suffix="per event" value={s.pricePayPerEvent} onChange={(n) => set({ pricePayPerEvent: n })} />
              <Field label="Conference Pro Pass" prefix="₹" suffix="per event" value={s.priceConferencePro} onChange={(n) => set({ priceConferencePro: n })} />
              <Field label="Institutional Pro" prefix="₹" suffix="per year" value={s.pricePro} onChange={(n) => set({ pricePro: n })} />
            </div>
          </Section>
        </>}
        {tab === "credits" && <>
          <PlatformAiStatus />
          <Section icon={Coins} title="Credit value & usage" desc="How credits are priced and what AI tools cost. Taken from the organizer's wallet; authors never pay.">
            <div className="rounded-2xl border bg-muted/30 p-4"><div className="flex items-center justify-between text-sm"><span className="font-medium">1 credit equals</span><strong className="font-display text-xl">₹{s.rate.toFixed(2)}</strong></div><Slider value={[s.rate]} onValueChange={(v) => set({ rate: v[0] ?? s.rate })} min={0.5} max={2} step={0.05} className="mt-3" /></div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Each certificate (after free ones)" suffix="credits" max={100} hint="0 = no charge after free limit." value={s.certCredits} onChange={(n) => set({ certCredits: n })} />
              <Field label="Welcome credits" suffix="credits" max={1000} hint="First workspace only. 0 to stop." value={s.welcomeCredits} onChange={(n) => set({ welcomeCredits: n })} />
              <Field label="Auto-fill from Word/PDF" suffix="per file" max={1000} value={s.autofillCredits} onChange={(n) => set({ autofillCredits: n })} />
              <Field label="Souvenir book" suffix="per abstract" max={1000} hint="Charged once per abstract." value={s.souvenirCredits} onChange={(n) => set({ souvenirCredits: n })} />
              <Field label="AI souvenir cover" suffix="per picture" max={1000} hint="0 = free." value={s.coverCredits} onChange={(n) => set({ coverCredits: n })} />
            </div>
          </Section>
          <Section icon={IndianRupee} title="Online fee charges" desc="Deducted from online registration fees before payout to organizers. Applies to every event unless changed for one event.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Pct label="Payment charges" hint="Gateway fee incl. GST (e.g. 2% + 18% GST = 2.36%)." value={s.gatewayFee} max={10} onChange={(n) => set({ gatewayFee: n })} />
              <Pct label="Service fee" hint="CerGeMA's own charge. 0 for none." value={s.serviceFee} max={30} onChange={(n) => set({ serviceFee: n })} />
            </div>
          </Section>
          <Section icon={Package} title="Recharge packs" desc="Packs organizers can buy to top up their wallet (up to 6).">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {s.packs.map((p, i) => <div key={i} className="relative rounded-2xl border bg-background p-4">
                <div className="flex items-start justify-between"><div><p className="font-display text-2xl font-semibold">₹{p.amount_inr.toLocaleString()}</p><p className="text-sm text-muted-foreground">{p.credits.toLocaleString()} credits{p.credits > 0 && ` · ₹${(p.amount_inr / p.credits).toFixed(2)}/credit`}</p></div><Button variant="ghost" size="icon" aria-label="Remove pack" disabled={s.packs.length <= 1} onClick={() => set({ packs: s.packs.filter((_, j) => j !== i) })}><Trash2 /></Button></div>
                {p.bonus_label && <span className="mt-2 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{p.bonus_label}</span>}
                <div className="mt-3 grid grid-cols-2 gap-2"><Field label="Price" prefix="₹" value={p.amount_inr} onChange={(n) => setPack(i, { amount_inr: n })} /><Field label="Credits" value={p.credits} onChange={(n) => setPack(i, { credits: n })} /></div>
                <label className="mt-2 block text-sm"><span className="font-medium">Label</span><Input className="mt-1.5" placeholder="e.g. Best value" value={p.bonus_label} maxLength={40} onChange={(e) => setPack(i, { bonus_label: e.target.value })} /></label>
              </div>)}
              {s.packs.length < 6 && <button onClick={() => set({ packs: [...s.packs, { amount_inr: 100, credits: 100, bonus_label: "" }] })} className="grid min-h-48 place-items-center rounded-lg border-2 border-dashed text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"><span className="flex items-center gap-2"><Plus className="size-4" />Add pack</span></button>}
            </div>
          </Section>
        </>}
        {tab === "languages" && <Section icon={Languages} title="Default languages" desc="Used for event descriptions and the AI writer everywhere, unless an organization picks its own."><LangPickers value={s.languages} onChange={(v) => set({ languages: v })} /></Section>}
      </div>
      {dirty && <div className="fixed inset-x-0 bottom-16 z-40 mx-auto flex w-[min(640px,calc(100%-2rem))] items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 shadow-lg md:bottom-6">
        <span className="text-sm font-medium">You have unsaved changes</span>
        <div className="flex gap-2"><Button variant="ghost" size="sm" onClick={() => q.data && setS(q.data)}>Discard</Button><Button size="sm" disabled={saving} onClick={() => void submit()}>{saving ? <LoaderCircle className="animate-spin" /> : <Save />}Save</Button></div>
      </div>}
    </>}
  </main>;
}
