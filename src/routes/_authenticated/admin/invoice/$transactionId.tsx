import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ArrowLeft, LoaderCircle, Printer } from "@/components/icons";
import { RowsSkeleton } from "@/components/PageEnter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getInvoice, updateInvoiceBilling } from "@/lib/invoice.functions";
import { amountInWords, GST_RATE, INDIAN_STATES, SELLER } from "@/lib/invoice";
import logo from "@/assets/mangal-hands-logo.webp.asset.json";

export const Route = createFileRoute("/_authenticated/admin/invoice/$transactionId")({
  head: () => ({ meta: [{ title: "Tax invoice | Utsara" }, { name: "description", content: "Download the GST tax invoice for your Utsara payment." }, { property: "og:title", content: "Utsara tax invoice" }, { property: "og:description", content: "GST tax invoice for a Utsara plan or wallet payment." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: InvoicePage,
});

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ist = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function InvoicePage() {
  const { transactionId } = Route.useParams();
  const fetchInvoice = useServerFn(getInvoice);
  const q = useQuery({ queryKey: ["invoice", transactionId], queryFn: () => fetchInvoice({ data: { id: transactionId } }) });
  useEffect(() => { document.body.classList.add("print-invoice"); return () => document.body.classList.remove("print-invoice"); }, []);
  const inv = q.data;
  return <main className="mx-auto w-full max-w-4xl px-4 pt-5 pb-24 sm:px-6 lg:pt-8">
    <div className="flex flex-wrap items-center gap-2"><Button asChild variant="ghost" size="sm"><Link to="/admin/wallet"><ArrowLeft />Wallet</Link></Button><span className="flex-1" />
      {inv && <Button onClick={() => window.print()}><Printer />Download / Print PDF</Button>}</div>
    {inv && <p className="mt-2 text-xs text-muted-foreground">In the print window choose “Save as PDF” to download.</p>}
    {q.isLoading ? <RowsSkeleton className="mt-8"/> : q.isError || !inv ? <p className="mt-8 text-sm text-destructive">This invoice could not be found.</p> : <>
      {inv.editable && <BillingForm inv={inv} />}
      <article id="invoice-sheet" className="mt-4 rounded-md border bg-card p-6 text-sm text-card-foreground sm:p-8">
        <header className="flex flex-wrap items-start gap-4 border-b pb-4">
          <img src={logo.url} alt="Mangal Hands" className="h-16 w-auto" />
          <div className="flex-1 min-w-56"><p className="text-lg font-bold">{SELLER.legalName}</p><p className="font-mono text-xs">GSTIN: {SELLER.gstin} · SAC: {SELLER.sac}</p>
            <p className="mt-2 text-xs"><strong>Registered Office:</strong> {SELLER.registeredOffice}</p>
            <p className="mt-1 text-xs"><strong>Incubation &amp; Innovation Hub:</strong> {SELLER.incubation}</p>
            <p className="mt-1 text-xs text-muted-foreground">{SELLER.website} · {SELLER.email}</p></div>
        </header>
        <div className="flex flex-wrap justify-between gap-3 border-b py-4"><div><p className="text-base font-bold uppercase tracking-wide text-primary">Tax Invoice</p><p className="text-xs text-muted-foreground">Original for recipient</p></div>
          <div className="text-right text-xs"><p>Invoice No: <strong className="font-mono">{inv.number}</strong></p><p>Date: <strong>{ist(inv.paidAt)}</strong></p><p>Place of supply: <strong>{inv.buyer.state ?? SELLER.state}</strong></p></div></div>
        <div className="grid gap-4 border-b py-4 sm:grid-cols-2">
          <div><p className="text-xs uppercase text-muted-foreground">Billed to</p><p className="font-semibold">{inv.buyer.name}</p>{inv.buyer.address && <p className="text-xs whitespace-pre-line">{inv.buyer.address}</p>}{inv.buyer.state && <p className="text-xs">{inv.buyer.state}</p>}<p className="text-xs">{[inv.buyer.email, inv.buyer.mobile].filter(Boolean).join(" · ")}</p>{inv.buyer.gstin && <p className="font-mono text-xs">GSTIN: {inv.buyer.gstin}</p>}</div>
          <div className="sm:text-right"><p className="text-xs uppercase text-muted-foreground">Payment</p><p className="inline-block rounded border-2 border-primary px-2 font-bold text-primary">PAID</p><p className="mt-1 text-xs">Online (Razorpay)</p>{inv.paymentId && <p className="font-mono text-xs">Payment ID: {inv.paymentId}</p>}{inv.orderId && <p className="font-mono text-xs">Order ID: {inv.orderId}</p>}</div>
        </div>
        <table className="mt-4 w-full text-left text-xs"><thead><tr className="border-b"><th className="py-2">Description</th><th>SAC</th><th className="text-right">Qty</th><th className="text-right">Taxable value</th></tr></thead>
          <tbody><tr className="border-b"><td className="py-2">{inv.item}</td><td>{SELLER.sac}</td><td className="text-right">1</td><td className="text-right">{inr(inv.breakup.taxable)}</td></tr></tbody></table>
        <dl className="ml-auto mt-3 w-full max-w-xs space-y-1 text-xs">
          <Row l="Taxable value" v={inr(inv.breakup.taxable)} />
          {inv.breakup.interState ? <Row l={`IGST @ ${GST_RATE}%`} v={inr(inv.breakup.igst)} /> : <><Row l={`CGST @ ${GST_RATE / 2}%`} v={inr(inv.breakup.cgst)} /><Row l={`SGST @ ${GST_RATE / 2}%`} v={inr(inv.breakup.sgst)} /></>}
          <div className="flex justify-between border-t pt-2 text-sm font-bold"><dt>Total (inclusive of GST)</dt><dd>{inr(inv.breakup.total)}</dd></div>
        </dl>
        <p className="mt-3 text-xs"><strong>Amount in words:</strong> {amountInWords(inv.breakup.total)}</p>
        <footer className="mt-6 border-t pt-3 text-[11px] text-muted-foreground"><p>All prices are inclusive of GST. Tax is not payable on reverse charge basis.</p><p>Utsara — A Mangal Hands Initiative. This is a computer-generated invoice and does not need a signature.</p></footer>
      </article></>}
  </main>;
}

function Row({ l, v }: { l: string; v: string }) { return <div className="flex justify-between"><dt>{l}</dt><dd>{v}</dd></div>; }

function BillingForm({ inv }: { inv: Awaited<ReturnType<typeof getInvoice>> }) {
  const save = useServerFn(updateInvoiceBilling); const qc = useQueryClient();
  const [gstin, setGstin] = useState(inv.buyer.gstin ?? ""); const [address, setAddress] = useState(inv.buyer.address ?? ""); const [state, setState] = useState(inv.buyer.state ?? "");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  async function submit() { setBusy(true); setMsg(""); try { const r = await save({ data: { id: inv.id, gstin, address, state: (state || null) as (typeof INDIAN_STATES)[number] | null } }); setMsg(r.message); if (r.ok) await qc.invalidateQueries({ queryKey: ["invoice", inv.id] }); } catch { setMsg("Could not save billing details."); } finally { setBusy(false); } }
  return <section className="mt-4 rounded-md border bg-card p-4 text-sm">
    <p className="font-semibold">Your billing details (optional)</p>
    <p className="text-xs text-muted-foreground">Add your organization's GSTIN and address to claim GST credit. You can change these until {ist(new Date(Date.parse(inv.editableUntil) - 1).toISOString())}.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2"><Input placeholder="GSTIN (optional)" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} />
      <select aria-label="State" className="h-9 rounded-md border bg-background px-2 text-sm" value={state} onChange={(e) => setState(e.target.value)}><option value="">State (optional)</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>
      <Input className="sm:col-span-2" placeholder="Billing address (optional)" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} /></div>
    <div className="mt-3 flex items-center gap-3"><Button size="sm" disabled={busy} onClick={() => void submit()}>{busy && <LoaderCircle className="animate-spin" />}Save details</Button>{msg && <p role="status" className="text-xs text-muted-foreground">{msg}</p>}</div>
  </section>;
}
