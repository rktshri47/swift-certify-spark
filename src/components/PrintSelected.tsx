import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { drawCertificate } from "@/components/CertificateRenderer";
import { issueCertificatesForPrint } from "@/lib/certificate.functions";

/** Makes one print-ready PDF (one A4 page per person) for the selected attendees. */
export function PrintSelected({ eventId, ids, onDone }: { eventId: string; ids: string[]; onDone: (note: string) => void }) {
  const run = useServerFn(issueCertificatesForPrint);
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!window.confirm(`Prepare certificates for ${ids.length} selected people for printing? Their certificates will be issued now.`)) return;
    setBusy(true);
    try {
      const r = await run({ data: { eventId, participantIds: ids } });
      if (!r.ok) return onDone(r.message);
      if (!r.certificates.length) return onDone("No certificates could be prepared for the selected people.");
      const portrait = r.template?.orientation === "portrait";
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ orientation: portrait ? "portrait" : "landscape", unit: "mm", format: "a4" });
      const w = portrait ? 210 : 297, h = portrait ? 297 : 210;
      const canvas = document.createElement("canvas");
      for (const [i, c] of r.certificates.entries()) {
        await drawCertificate(canvas, c, r.template);
        if (i > 0) doc.addPage();
        doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, w, h);
      }
      doc.save(`Certificates_print_${r.certificates.length}.pdf`);
      onDone(`Print file ready with ${r.certificates.length} certificates.${r.skipped ? ` ${r.skipped} could not be prepared.` : ""}`);
    } catch { onDone("Could not prepare the print file. Please try again."); } finally { setBusy(false); }
  }
  return <Button size="sm" variant="secondary" title="Tick people in the list to print their certificates" disabled={busy || !ids.length} onClick={() => void go()}>{busy ? <LoaderCircle className="animate-spin" /> : <Printer />}Print{ids.length ? ` (${ids.length})` : ""}</Button>;
}
