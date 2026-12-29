import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { QuotaNote } from "@/components/QuotaNote";
import { drawCertificate } from "@/components/CertificateRenderer";
import { issueCertificatesForPrint } from "@/lib/certificate.functions";
import { certificateFileName, inGroups, planDownload, ZIP_BATCH, ZIP_PART, type Skipped } from "@/lib/certificate-zip";

type Person = Parameters<typeof planDownload>[0][number];

/** One PDF per person in a ZIP. Issues the certificates that are not issued yet, so it says how many before it starts. */
export function DownloadAllCertificates({ eventId, eventTitle, people, onClose, onDone }: { eventId: string; eventTitle: string; people: Person[]; onClose: () => void; onDone: () => void }) {
  const issue = useServerFn(issueCertificatesForPrint);
  // Fixed when the window opens, so the numbers do not change while the list behind it refreshes.
  const [plan] = useState(() => planDownload(people));
  const [state, setState] = useState<"ask" | "working" | "done">("ask");
  const [ready, setReady] = useState(0); const [skipped, setSkipped] = useState<Skipped[]>(plan.skipped);
  const [message, setMessage] = useState(""); const [stopping, setStopping] = useState(false);
  const stop = useRef(false);
  const total = plan.ready.length; const parts = Math.ceil(total / ZIP_PART);

  async function run() {
    setState("working");
    let made = 0, file = 0, problem = "";
    const left: Skipped[] = [];
    try {
      const [{ default: JSZip }, { jsPDF }] = await Promise.all([import("jszip"), import("jspdf")]);
      const canvas = document.createElement("canvas");
      let zip = new JSZip(), inZip = 0;
      const save = async () => {
        if (!inZip) return;
        const url = URL.createObjectURL(await zip.generateAsync({ type: "blob", compression: "STORE" }));
        const a = document.createElement("a"); a.href = url; file += 1;
        a.download = `Certificates ${eventTitle.replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 60)}${parts > 1 ? ` part ${file}` : ""}.zip`; a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        zip = new JSZip(); inZip = 0;
      };
      try {
        for (const group of inGroups(plan.ready, ZIP_BATCH)) {
          if (stop.current) break;
          const r = await issue({ data: { eventId, participantIds: group.map((p) => p.id) } });
          if (!r.ok) { problem = r.message; break; }
          left.push(...r.skippedPeople);
          // Once issued, every certificate of the group is put in the file, even after Cancel: it may have used a credit.
          for (const c of r.certificates) {
            await drawCertificate(canvas, c, r.template);
            const portrait = r.template?.orientation === "portrait";
            const doc = new jsPDF({ orientation: portrait ? "portrait" : "landscape", unit: "mm", format: "a4" });
            doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, portrait ? 210 : 297, portrait ? 297 : 210);
            zip.file(certificateFileName(c.nameEnglish, c.certificateId), doc.output("arraybuffer"));
            made += 1; inZip += 1; setReady(made);
          }
          if (inZip + ZIP_BATCH > ZIP_PART) await save();
        }
      } catch { problem = "The download stopped because of a connection or browser problem. Start again to get the rest; certificates already issued are not charged twice."; }
      await save();
    } catch { problem = "The ZIP file could not be made. Please try again."; }
    setSkipped([...plan.skipped, ...left]);
    setMessage(`${made} ${made === 1 ? "certificate" : "certificates"} downloaded${file > 1 ? ` in ${file} ZIP files` : ""}.${stop.current && made + left.length < total ? " You stopped the rest; they were not issued." : ""}${problem ? ` ${problem}` : ""}`);
    setState("done"); onDone();
  }

  return <Dialog open onOpenChange={(o) => { if (!o && state !== "working") onClose(); }}>
    <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
      <DialogHeader><DialogTitle>Download all certificates</DialogTitle>
        <DialogDescription>{state === "ask" ? "One PDF for each person, together in a ZIP file. Nothing is emailed." : state === "working" ? "Keep this page open until it finishes." : message}</DialogDescription></DialogHeader>
      {state === "ask" && <div className="space-y-3 text-sm">
        {total === 0 ? <p>No one is ready for a certificate yet.</p> : <>
          <p><strong>{total}</strong> {total === 1 ? "certificate" : "certificates"} will be in the file{parts > 1 ? `, split into ${parts} ZIP files` : ""}. {plan.toIssue ? <><strong>{plan.toIssue}</strong> of them will be issued now, which can use credits.</> : "All of them are already issued, so no credits are used."}</p>
          {plan.toIssue > 0 && <QuotaNote eventId={eventId} willUse={plan.toIssue} />}
          {parts > 1 && <p className="text-xs text-muted-foreground">Your browser may ask to allow several downloads. Choose Allow.</p>}</>}
      </div>}
      {state === "working" && <div className="space-y-2"><Progress value={total ? (ready / total) * 100 : 0} /><p role="status" className="text-sm text-muted-foreground">{stopping ? "Finishing the certificates already issued…" : `${ready} of ${total} ready`}</p></div>}
      {state !== "working" && skipped.length > 0 && <details open={state === "done"} className="rounded-2xl border p-3 text-sm"><summary className="cursor-pointer font-medium">{skipped.length} {skipped.length === 1 ? "person" : "people"} left out</summary>
        <ul className="mt-2 max-h-48 divide-y overflow-y-auto">{skipped.map((s) => <li key={s.certificateId} className="py-1.5"><span className="font-medium">{s.name}</span> <span className="font-mono text-xs text-muted-foreground">{s.certificateId}</span><span className="block text-xs text-muted-foreground">{s.reason}</span></li>)}</ul></details>}
      <DialogFooter className="gap-2">
        {state === "ask" && <><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!total} onClick={() => void run()}><Download />{plan.toIssue ? `Issue ${plan.toIssue} and download` : "Download"}</Button></>}
        {state === "working" && <Button variant="outline" disabled={stopping} onClick={() => { stop.current = true; setStopping(true); }}>{stopping ? "Stopping…" : "Cancel"}</Button>}
        {state === "done" && <Button onClick={onClose}>Close</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
