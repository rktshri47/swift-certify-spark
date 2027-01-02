import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, CheckCircle2, Download, IndianRupee, LoaderCircle } from "@/components/icons";
import { PublicHeader } from "@/components/PublicHeader";
import { MobileBar } from "@/components/MobileBar";
import { Button } from "@/components/ui/button";
import { FeeBreakup } from "@/components/FeeBreakup";
import { rupees } from "@/lib/convenience-fee";
import { getPayInfo, setPayCategory, startPublicFeePayment, confirmPublicFeePayment } from "@/lib/public-pay.functions";

const payQuery = (id: string) => queryOptions({ queryKey: ["pay", id], queryFn: () => getPayInfo({ data: { registrationId: id } }) });

export const Route = createFileRoute("/pay/$registrationId")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(payQuery(params.registrationId)),
  head: () => ({ meta: [
    { title: "Pay your fee — Utsara" },
    { name: "description", content: "Pay your event fee by UPI or card in one step. No sign-in needed." },
    { property: "og:title", content: "Pay your event fee — Utsara" },
    { property: "og:description", content: "Pay by UPI or card and unlock your certificate." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PayPage,
});

function PayPage() {
  const { registrationId } = Route.useParams();
  const { data } = useSuspenseQuery(payQuery(registrationId));
  const qc = useQueryClient();
  const saveCat = useServerFn(setPayCategory); const start = useServerFn(startPublicFeePayment); const confirm = useServerFn(confirmPublicFeePayment);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["pay", registrationId] });

  const card = "blur-block relative z-10 mx-auto max-w-md space-y-4 rounded-3xl border bg-card p-6 text-card-foreground shadow-2xl sm:p-8";
  if (!data) return <Shell><div className={card}><h1 className="font-display text-2xl font-semibold">Registration not found</h1><p className="text-sm text-muted-foreground">Please check the link or your Registration ID.</p></div></Shell>;

  async function pick(category: string) {
    setBusy(true); setErr("");
    try { const r = await saveCat({ data: { registrationId, category } }); if (!r.ok) setErr(r.message); await refresh(); } finally { setBusy(false); }
  }
  async function pay() {
    setBusy(true); setErr("");
    try {
      const o = await start({ data: { registrationId } });
      if (!o.ok) { setErr(o.message); return; }
      const { openRazorpay } = await import("@/lib/razorpay-checkout");
      const proof = await openRazorpay({ keyId: o.keyId, orderId: o.orderId, amountPaise: o.amountPaise, description: o.description, prefill: o.prefill });
      if (!proof) { await refresh(); setErr("Payment window closed. If money was deducted, reopen this page in a minute — it will update automatically."); return; }
      const r = await confirm({ data: { registrationId, ...proof } });
      if (r.ok) { setDone(r.reference); await refresh(); } else setErr(r.message);
    } catch { setErr("Something went wrong. Please try again."); } finally { setBusy(false); }
  }

  const settled = data.status !== "pending";
  const needsCat = data.tiers.length > 0 && !data.category;
  return <Shell><div className={card}>
    <p className="text-sm font-semibold uppercase text-primary">{data.organizationName}</p>
    <h1 className="font-display text-2xl font-semibold">{data.eventTitle}</h1>
    <div className="rounded-2xl bg-muted/60 p-3 text-sm"><p className="font-semibold">{data.name}</p><p className="font-mono text-xs text-muted-foreground">{data.registrationId}</p>
      {data.category && <p className="mt-1 text-xs text-muted-foreground">Category: {data.category}</p>}</div>
    {settled ? <div className="space-y-3">
      <p className="flex items-center gap-2 rounded-2xl bg-success/10 p-3 text-sm font-semibold text-success"><CheckCircle2 className="size-5" />{done ? `Payment successful! (${done})` : data.status === "paid" ? `Fee paid${data.paid ? `: ${rupees(data.paid)}` : ""}` : "No fee is due."}</p>
      <p className="text-sm text-muted-foreground">Your certificate is unlocked. It can be downloaded once you have attended and the event has ended.</p>
      <Button asChild className="w-full"><Link to="/download" search={{ id: data.registrationId }}><Download />Download certificate</Link></Button>
    </div> : <>
      {needsCat ? <div className="space-y-2"><p className="text-sm font-semibold">Choose your category</p>
        {data.tiers.map((t) => <Button key={t.name} variant="outline" className="w-full justify-between" disabled={busy} onClick={() => void pick(t.name)}><span>{t.name}</span><span>₹{t.fee}</span></Button>)}</div>
      : <><div className="text-center"><p className="text-sm text-muted-foreground">Fee to pay</p><p className="flex items-center justify-center font-display text-4xl font-semibold"><IndianRupee className="size-8" />{rupees(data.total).slice(1)}</p></div>
        {data.convenienceFee > 0 && <FeeBreakup fee={data.due} convenienceFee={data.convenienceFee} total={data.total} />}
        <Button size="lg" className="w-full" disabled={busy} onClick={() => void pay()}>{busy ? <LoaderCircle className="animate-spin" /> : <BadgeCheck />}Pay {rupees(data.total)} by UPI / Card</Button>
        <p className="text-center text-xs text-muted-foreground">No sign-in needed. Your certificate unlocks as soon as the payment is done.</p></>}
    </>}
    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
  </div></Shell>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen pb-24"><PublicHeader /><main className="px-2"><div className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night px-3 py-14 md:py-24">{children}</div></main><MobileBar /></div>;
}
