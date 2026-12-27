import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { FileText, LoaderCircle, WalletCards } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { Input } from "@/components/ui/input";
import { adjustWalletCredits } from "@/lib/platform-admin.functions";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { confirmDemoPayment, confirmLiveRecharge, createRechargeOrder, getWallet } from "@/lib/wallet.functions";
import { PlatformAiStatus } from "@/components/PlatformAiStatus";

export const Route = createFileRoute("/_authenticated/admin/wallet")({
  head: () => ({ meta: [{ title: "Wallet | CerGeMA" }, { name: "description", content: "Recharge certificate credits for your organization." }, { property: "og:title", content: "CerGeMA Wallet" }, { property: "og:description", content: "Recharge certificate credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: WalletPage,
});

function WalletPage() {
  const fetchWallet = useServerFn(getWallet); const order = useServerFn(createRechargeOrder); const confirm = useServerFn(confirmDemoPayment); const confirmLive = useServerFn(confirmLiveRecharge);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["wallet"], queryFn: () => fetchWallet() });
  const [activeOrg] = useActiveOrgId(); const [orgId, setOrgId] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [pending, setPending] = useState<{ orderId: string; amountInr: number; credits: number; packIndex: number } | null>(null);
  const isPlatform = Boolean(q.data?.platformAdmin) && (!activeOrg || activeOrg === PLATFORM_SCOPE);
  useEffect(() => { if (isPlatform) return; const list = q.data?.orgs ?? []; const pick = list.find((o) => o.id === activeOrg) ?? list[0]; if (pick) setOrgId(pick.id); }, [q.data, activeOrg, isPlatform]);
  const org = q.data?.orgs.find((o) => o.id === orgId);
  async function buy(packIndex: number) { setBusy(true); setMsg(""); try { const r = await order({ data: { organizationId: orgId, packIndex } });
    if (!r.demo) { const { openRazorpay } = await import("@/lib/razorpay-checkout"); const proof = await openRazorpay({ keyId: r.keyId, orderId: r.orderId, amountPaise: r.amountPaise, description: `${r.credits} credits` });
      if (!proof) { setMsg("Payment cancelled."); return; } await confirmLive({ data: proof }); setMsg(`Payment successful — ${r.credits.toLocaleString()} credits added.`); await qc.invalidateQueries({ queryKey: ["wallet"] }); return; }
    setPending({ ...r, packIndex }); } catch (e) { setMsg(e instanceof Error ? e.message : "Could not start payment."); } finally { setBusy(false); } }
  async function pay() { if (!pending) return; setBusy(true); try { await confirm({ data: { organizationId: orgId, packIndex: pending.packIndex, orderId: pending.orderId } }); setMsg(`Test payment successful — ${pending.credits.toLocaleString()} credits added.`); setPending(null); await qc.invalidateQueries({ queryKey: ["wallet"] }); } catch { setMsg("Payment could not be confirmed."); } finally { setBusy(false); } }
  if (isPlatform) return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8"><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-4xl font-semibold">All wallets</h1>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError || !q.data ? <p className="mt-8 text-sm text-destructive">Wallets could not be loaded.</p> : <PlatformWallet data={q.data} />}</main>;
  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <p className="text-sm font-semibold uppercase text-primary">Organization</p><h1 className="mt-1 font-display text-4xl font-semibold">Wallet</h1>
    {q.data?.demo && <p className="mt-4 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-sm">Demo mode — payments are simulated. No real money is charged.</p>}
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p className="mt-8 text-sm text-destructive">Wallet could not be loaded.</p> : !q.data?.orgs.length ? <p className="mt-8 text-sm text-muted-foreground">Only the organization admin or an event coordinator can recharge the wallet. See the Team page to contact them.</p> : <>
      <section className="mt-6 rounded-2xl border bg-card p-6"><div className="flex flex-wrap items-center gap-4"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><WalletCards /></span><div className="flex-1"><p className="font-semibold">{org?.name}</p><p className="text-xs text-muted-foreground">{org ? `${TIER_LABEL[org.tier] ?? org.tier} plan` : ""}</p></div><div className="text-right"><p className="text-xs uppercase text-muted-foreground">Balance</p><p className="text-3xl font-semibold">{(org?.wallet_balance_credits ?? 0).toLocaleString()} <span className="text-base font-normal text-muted-foreground">credits</span></p><p className="mt-1 text-xs text-muted-foreground">{org?.tier === "pay_per_event" ? "Certificates left for the latest full event" : "Free certificates left this month"}: <strong>{(org?.freeLeft ?? 0).toLocaleString()}</strong> of {(org?.quota ?? 0).toLocaleString()}</p>{org?.allowanceEvent && <p className="mt-1 text-xs text-muted-foreground">{org.allowanceEvent.title} · {org.allowanceEvent.event_level === "conference_pro" ? "Conference Pro" : "Standard"}</p>}</div></div></section>
      {q.data.platformAdmin && org && (q.data.myOrgIds.includes(org.id)
        ? <p className="mt-4 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-sm"><strong>You are an admin of this organization.</strong> You can buy a pack below (for an official receipt), or add credits directly without payment using "Add / adjust".</p>
        : <p className="mt-4 rounded-2xl border bg-muted p-3 text-sm"><strong>SuperAdmin view: {org.name}.</strong> The Buy packs are meant for this organization's own admins. As SuperAdmin you can add or reduce credits directly with "Add / adjust".</p>)}
      {q.data.platformAdmin && org && <div className="mt-4 rounded-2xl border bg-card"><OrgWalletRow o={org} /></div>}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">{q.data.packs.map((p, i) => <div key={i} className="rounded-2xl border bg-card p-5">{p.bonus_label && <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{p.bonus_label}</span>}<p className="mt-3 text-3xl font-semibold">₹{p.amount_inr.toLocaleString()}</p><p className="text-sm text-muted-foreground">{p.credits.toLocaleString()} credits</p><Button className="mt-4 w-full" disabled={busy || !orgId} onClick={() => void buy(i)}>Buy</Button></div>)}</div>
      {msg && <p role="status" className="mt-4 rounded-2xl bg-muted p-3 text-sm">{msg}</p>}
      <h2 className="mt-10 font-semibold">History</h2><div className="mt-3 divide-y rounded-2xl border bg-card">{q.data.history.filter((h) => h.organization_id === orgId).map((h) => <div key={h.id} className="flex justify-between p-3 text-sm"><div><p>{h.description ?? h.transaction_type}</p><p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString()}</p>{h.invoice_number && <Link to="/admin/invoice/$transactionId" params={{ transactionId: h.id }} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline"><FileText className="size-3.5" />Tax invoice {h.invoice_number}</Link>}</div><p className="font-semibold">{h.credits > 0 ? "+" : ""}{h.credits.toLocaleString()}</p></div>)}{!q.data.history.some((h) => h.organization_id === orgId) && <p className="p-3 text-sm text-muted-foreground">No transactions yet.</p>}</div>
    </>}
    <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}><DialogContent><DialogHeader><DialogTitle>Razorpay test checkout</DialogTitle><DialogDescription>Simulated payment of ₹{pending?.amountInr.toLocaleString()} for {pending?.credits.toLocaleString()} credits.</DialogDescription></DialogHeader><div className="flex gap-2"><Button className="flex-1" disabled={busy} onClick={() => void pay()}>{busy && <LoaderCircle className="animate-spin" />}Pay (test)</Button><Button variant="outline" onClick={() => { setPending(null); setMsg("Payment cancelled."); }}>Cancel</Button></div></DialogContent></Dialog>
  </main>;
}

type WalletData = Awaited<ReturnType<typeof getWallet>>;
function PlatformWallet({ data }: { data: WalletData }) {
  const names = new Map(data.orgs.map((o) => [o.id, o.name]));
  const total = data.orgs.reduce((a, o) => a + Number(o.wallet_balance_credits ?? 0), 0);
  const revenue = data.history.filter((h) => h.transaction_type === "recharge").reduce((a, h) => a + (h.amount_minor ?? 0), 0) / 100;
  const low = data.orgs.filter((o) => Number(o.wallet_balance_credits) < 50);
  return <>
    <PlatformAiStatus />
    <div className="mt-6 grid gap-3 sm:grid-cols-3">
      {[["Credits with all organizations", total.toLocaleString("en-IN")], ["Recent recharges", `₹${revenue.toLocaleString("en-IN")}`], ["Low balance (under 50)", low.length.toString()]].map(([l, v]) => <div key={l} className="rounded-2xl border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="mt-1 text-2xl font-semibold">{v}</p></div>)}
    </div>
    <h2 className="mt-8 font-semibold">Organizations ({data.orgs.length})</h2>
    <div className="mt-3 divide-y rounded-2xl border bg-card">{data.orgs.map((o) => <OrgWalletRow key={o.id} o={o} />)}</div>
    <h2 className="mt-8 font-semibold">All transactions</h2>
    <div className="mt-3 divide-y rounded-2xl border bg-card">{data.history.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No transactions yet.</p> : data.history.map((h) => <div key={h.id} className="flex justify-between gap-3 p-3 text-sm"><div><p className="font-medium">{names.get(h.organization_id) ?? "—"}</p><p className="text-xs text-muted-foreground">{h.description ?? h.transaction_type} · {new Date(h.created_at).toLocaleString()}</p></div><p className="font-semibold">{h.credits > 0 ? "+" : ""}{Number(h.credits).toLocaleString()}</p></div>)}</div>
  </>;
}

function OrgWalletRow({ o }: { o: WalletData["orgs"][number] }) {
  const adjust = useServerFn(adjustWalletCredits); const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [credits, setCredits] = useState(""); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function save() { setBusy(true); setMsg(""); try { const r = await adjust({ data: { organizationId: o.id, credits: Number(credits), reason } }); if (r.ok) { setMsg(`Balance is now ${r.balance}.`); setCredits(""); setReason(""); await qc.invalidateQueries({ queryKey: ["wallet"] }); } else setMsg(r.message); } catch { setMsg("Enter a non-zero amount and a reason."); } finally { setBusy(false); } }
  const lowBal = Number(o.wallet_balance_credits) < 50;
  return <div className="p-4 text-sm">
    <div className="flex flex-wrap items-center gap-3"><div className="mr-auto"><p className="font-semibold">{o.name}</p><p className="text-xs text-muted-foreground">{TIER_LABEL[o.tier] ?? o.tier} plan · Included certificates {o.used.toLocaleString()} used of {o.quota.toLocaleString()} · {o.tier === "pay_per_event" ? "for the latest full event" : "this month"}</p>{o.allowanceEvent && <p className="text-xs text-muted-foreground">{o.allowanceEvent.title} · {o.allowanceEvent.event_level === "conference_pro" ? "Conference Pro" : "Standard"}</p>}</div>
      <p className={`text-lg font-semibold ${lowBal ? "text-destructive" : ""}`}>{Number(o.wallet_balance_credits).toLocaleString()} <span className="text-xs font-normal text-muted-foreground">credits</span></p>
      <Button size="sm" variant="outline" onClick={() => setOpen(!open)}>Add / adjust</Button></div>
    {open && <div className="mt-3 flex flex-wrap gap-2"><Input type="number" placeholder="Credits (e.g. 500 or -100)" value={credits} onChange={(e) => setCredits(e.target.value)} className="w-48" /><Input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-w-40 flex-1" /><Button size="sm" disabled={busy} onClick={() => void save()}>{busy && <LoaderCircle className="animate-spin" />}Save</Button></div>}
    {msg && <p role="status" className="mt-2 text-xs text-muted-foreground">{msg}</p>}
  </div>;
}
