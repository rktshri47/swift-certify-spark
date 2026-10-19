import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { LoaderCircle, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useActiveOrgId } from "@/hooks/use-active-org";
import { TIER_LABEL } from "@/components/OrgDialogs";
import { confirmDemoPayment, createRechargeOrder, getWallet } from "@/lib/wallet.functions";

export const Route = createFileRoute("/_authenticated/admin/wallet")({
  head: () => ({ meta: [{ title: "Wallet | CerGeMA" }, { name: "description", content: "Recharge certificate credits for your organization." }, { property: "og:title", content: "CerGeMA Wallet" }, { property: "og:description", content: "Recharge certificate credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: WalletPage,
});

function WalletPage() {
  const fetchWallet = useServerFn(getWallet); const order = useServerFn(createRechargeOrder); const confirm = useServerFn(confirmDemoPayment);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["wallet"], queryFn: () => fetchWallet() });
  const [activeOrg] = useActiveOrgId(); const [orgId, setOrgId] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [pending, setPending] = useState<{ orderId: string; amountInr: number; credits: number; packIndex: number } | null>(null);
  const isPlatform = activeOrg === PLATFORM_SCOPE;
  useEffect(() => { if (isPlatform) return; const list = q.data?.orgs ?? []; const pick = list.find((o) => o.id === activeOrg) ?? list[0]; if (pick) setOrgId(pick.id); }, [q.data, activeOrg, isPlatform]);
  const org = q.data?.orgs.find((o) => o.id === orgId);
  async function buy(packIndex: number) { setBusy(true); setMsg(""); try { const r = await order({ data: { organizationId: orgId, packIndex } }); setPending({ ...r, packIndex }); } catch { setMsg("Could not start payment."); } finally { setBusy(false); } }
  async function pay() { if (!pending) return; setBusy(true); try { await confirm({ data: { organizationId: orgId, packIndex: pending.packIndex, orderId: pending.orderId } }); setMsg(`Test payment successful — ${pending.credits.toLocaleString()} credits added.`); setPending(null); await qc.invalidateQueries({ queryKey: ["wallet"] }); } catch { setMsg("Payment could not be confirmed."); } finally { setBusy(false); } }
  if (isPlatform) return <main className="max-w-5xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Platform</p><h1 className="mt-1 font-display text-4xl font-semibold">All wallets</h1>
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError || !q.data ? <p className="mt-8 text-sm text-destructive">Wallets could not be loaded.</p> : <PlatformWallet data={q.data} />}</main>;
  return <main className="max-w-4xl p-4 pb-24 md:p-8">
    <p className="text-sm font-semibold uppercase text-primary">Organization</p><h1 className="mt-1 font-display text-4xl font-semibold">Wallet</h1>
    {q.data?.demo && <p className="mt-4 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">Demo mode — payments are simulated. No real money is charged.</p>}
    {q.isLoading ? <p className="mt-8 text-sm text-muted-foreground">Loading…</p> : q.isError ? <p className="mt-8 text-sm text-destructive">Wallet could not be loaded.</p> : !q.data?.orgs.length ? <p className="mt-8 text-sm text-muted-foreground">Only organization admins can manage the wallet.</p> : <>
      <section className="mt-6 rounded-md border bg-card p-6"><div className="flex flex-wrap items-center gap-4"><span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><WalletCards /></span><div className="flex-1"><p className="font-semibold">{org?.name}</p><p className="text-xs text-muted-foreground">{org ? `${TIER_LABEL[org.tier] ?? org.tier} plan` : ""}</p></div><div className="text-right"><p className="text-xs uppercase text-muted-foreground">Balance</p><p className="text-3xl font-semibold">{(org?.wallet_balance_credits ?? 0).toLocaleString()} <span className="text-base font-normal text-muted-foreground">credits</span></p><p className="mt-1 text-xs text-muted-foreground">Free certificates left this month: <strong>{(org?.freeLeft ?? 0).toLocaleString()}</strong> of {(org?.quota ?? 0).toLocaleString()}</p></div></div></section>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">{q.data.packs.map((p, i) => <div key={i} className="rounded-md border bg-card p-5">{p.bonus_label && <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{p.bonus_label}</span>}<p className="mt-3 text-3xl font-semibold">₹{p.amount_inr.toLocaleString()}</p><p className="text-sm text-muted-foreground">{p.credits.toLocaleString()} credits</p><Button className="mt-4 w-full" disabled={busy || !orgId} onClick={() => void buy(i)}>Buy</Button></div>)}</div>
      {msg && <p role="status" className="mt-4 rounded-md bg-muted p-3 text-sm">{msg}</p>}
      <h2 className="mt-10 font-semibold">History</h2><div className="mt-3 divide-y rounded-md border bg-card">{q.data.history.filter((h) => h.organization_id === orgId).map((h) => <div key={h.id} className="flex justify-between p-3 text-sm"><div><p>{h.description ?? h.transaction_type}</p><p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString()}</p></div><p className="font-semibold">{h.credits > 0 ? "+" : ""}{h.credits.toLocaleString()}</p></div>)}{!q.data.history.some((h) => h.organization_id === orgId) && <p className="p-3 text-sm text-muted-foreground">No transactions yet.</p>}</div>
    </>}
    <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}><DialogContent><DialogHeader><DialogTitle>Razorpay test checkout</DialogTitle><DialogDescription>Simulated payment of ₹{pending?.amountInr.toLocaleString()} for {pending?.credits.toLocaleString()} credits.</DialogDescription></DialogHeader><div className="flex gap-2"><Button className="flex-1" disabled={busy} onClick={() => void pay()}>{busy && <LoaderCircle className="animate-spin" />}Pay (test)</Button><Button variant="outline" onClick={() => { setPending(null); setMsg("Payment cancelled."); }}>Cancel</Button></div></DialogContent></Dialog>
  </main>;
}
