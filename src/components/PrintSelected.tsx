import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Printer } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { drawCertificate } from "@/components/CertificateRenderer";
import { issueCertificatesForPrint } from "@/lib/certificate.functions";

/** Makes one print-ready PDF (one A4 page per person) for the selected attendees. */
export function PrintSelected({ eventId, ids, onDone }: { eventId: string; ids: string[]; onDone: (note: string) => void }) {
  const run = useServerFn(issueCertificatesForPrint);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [background, setBackground] = useState(true);
  const [signatures, setSignatures] = useState(true);
  async function go() {
    setOpen(false); setBusy(true);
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
        await drawCertificate(canvas, c, r.template, { background, signatures });
        if (i > 0) doc.addPage();
        doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, w, h);
      }
      doc.save(`Certificates_print_${r.certificates.length}.pdf`);
      onDone(`Print file ready with ${r.certificates.length} certificates.${r.skipped ? ` ${r.skipped} could not be prepared.` : ""}`);
    } catch { onDone("Could not prepare the print file. Please try again."); } finally { setBusy(false); }
  }
  return <>
    <Button size="sm" variant="secondary" title="Tick people in the list to print their certificates" disabled={busy || !ids.length} onClick={() => setOpen(true)}>{busy ? <LoaderCircle className="animate-spin" /> : <Printer />}Print{ids.length ? ` (${ids.length})` : ""}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Print {ids.length} {ids.length === 1 ? "certificate" : "certificates"}</DialogTitle>
          <DialogDescription>Their certificates will be issued now. Copies people download themselves are always complete.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <label className="flex items-start gap-3">
            <Checkbox className="mt-0.5" checked={background} onCheckedChange={(v) => setBackground(v === true)} />
            <span><span className="block text-sm font-medium">Print background</span><span className="block text-xs text-muted-foreground">Turn off for paper that is already printed. Only the name, QR and ID are added.</span></span>
          </label>
          <label className="flex items-start gap-3">
            <Checkbox className="mt-0.5" checked={signatures} onCheckedChange={(v) => setSignatures(v === true)} />
            <span><span className="block text-sm font-medium">Print signatures</span><span className="block text-xs text-muted-foreground">Turn off to sign by hand with a pen.</span></span>
          </label>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => void go()}><Printer />Print</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
