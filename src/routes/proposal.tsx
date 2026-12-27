import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Printer, ArrowLeft } from "@/components/icons";

export const Route = createFileRoute("/proposal")({
  head: () => ({ meta: [
    { title: "1-Page Proposal for Approval — CerGeMA" },
    { name: "description", content: "A ready one-page proposal to get approval for using CerGeMA for your free or paid event." },
    { property: "og:title", content: "1-Page Proposal for Approval — CerGeMA" },
    { property: "og:description", content: "Print or save a ready proposal for your management, board or client." },
    { property: "og:type", content: "article" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Proposal,
});

const FEATURES: [string, string][] = [
  ["Bilingual certificates (Hindi + English)", "Names and text print clearly in Devanagari and English. No broken fonts, no retyping, no design charges."],
  ["One-click souvenir & abstract book", "Participants submit abstracts online. Old Hindi fonts are cleaned up automatically, and a print-ready A4 souvenir book is made in one click — saving weeks of compiling and layout cost."],
  ["Free or paid events", "Online registration with an instant entry pass. Collect fees online when needed; free events work fully too."],
  ["Phone-scan entry", "Volunteers scan passes with a phone camera. No paper registers at the gate."],
  ["Certificates anyone can check", "Every certificate has a QR code that can be checked online for life, ending fake certificates and verification calls."],
  ["Team working together", "Give coordinators and volunteers their own access without sharing passwords."],
];
const ROI: [string, string][] = [
  ["Certificate design and printing per participant", "Digital, verifiable certificate"],
  ["Souvenir layout by an outside operator", "Included — one click"],
  ["3–4 people at the gate with registers", "Phone scan, instant"],
  ["40+ committee hours", "Done in minutes"],
];

function Proposal() {
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("print") === "1") {
      const t = setTimeout(() => window.print(), 600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, []);
  return <div className="min-h-screen bg-muted/40 py-8 print:bg-background print:py-0">
    <style>{`@page{size:A4;margin:12mm}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`}</style>
    <div className="mx-auto mb-4 flex max-w-3xl justify-between px-4 print:hidden">
      <Link to="/pricing" className="inline-flex items-center gap-2 text-sm"><ArrowLeft className="size-4"/>Back to pricing</Link>
      <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Printer className="size-4"/>Print / Save as PDF</button>
    </div>
    <article className="mx-auto max-w-3xl bg-card p-8 text-sm leading-6 shadow print:max-w-none print:p-0 print:shadow-none">
      <header className="border-b-2 border-primary pb-3">
        <p className="text-xs font-semibold uppercase text-primary">Proposal for approval</p>
        <h1 className="font-display text-2xl font-semibold">Using CerGeMA for our event(s)</h1>
        <p className="text-muted-foreground">Smart event registration and secure certificates — cergema.mangalhands.com</p>
      </header>
      <p className="mt-4"><b>To:</b> Management / Director / Principal / Board / Client &nbsp; <b>From:</b> Event coordinator / Organizing committee</p>
      <h2 className="mt-4 font-semibold">1. Summary</h2>
      <p>Running a seminar, conference, workshop or training means a lot of manual work: registrations, fees, entry checks, certificates and the souvenir book. CerGeMA does all of this in one place, saving many hours of work and giving genuine, bilingual certificates and a ready souvenir book.</p>
      <h2 className="mt-4 font-semibold">2. Who can use it</h2>
      <p>Colleges and universities, research bodies, NGOs, training and coaching centres, companies, cultural groups and individual organizers — for <b>both free and paid events</b>.</p>
      <h2 className="mt-4 font-semibold">3. What saves us time and effort</h2>
      <ul className="mt-1 space-y-1">{FEATURES.map(([t, d]) => <li key={t} className="break-inside-avoid"><b>{t}:</b> {d}</li>)}</ul>
      <h2 className="mt-4 font-semibold">4. Savings</h2>
      <table className="mt-1 w-full border text-left break-inside-avoid"><thead className="bg-muted"><tr><th className="border p-2">Today (manual)</th><th className="border p-2">With CerGeMA</th></tr></thead>
        <tbody>{ROI.map(([a, b]) => <tr key={a}><td className="border p-2">{a}</td><td className="border p-2">{b}</td></tr>)}</tbody></table>
      <h2 className="mt-4 font-semibold">5. Recommendation</h2>
      <p>We recommend using CerGeMA for our upcoming program. We can start on the Free plan, or take a Standard Event Pass for our own logo and bilingual certificates, or a Conference Pro Pass when we also need papers and the souvenir book. Current prices are listed at cergema.mangalhands.com/pricing.</p>
      <div className="mt-8 grid grid-cols-3 gap-4 text-xs">
        {["Submitted by (name & role)", "Organization / Department", "Date & signature"].map((l) => <div key={l} className="border-t pt-1 text-muted-foreground">{l}</div>)}
      </div>
    </article>
  </div>;
}
