import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CERTIFICATE_PURPOSES, purposeFor, type CertificateBatch } from "@/lib/certificate-batch";
import { VoiceInput } from "./VoiceInput";

export function CertificateBatchFields({ title, value, onTitle, onChange, voice = false, disabled = false }: {
  title: string; value: CertificateBatch; onTitle: (title: string) => void; onChange: (value: CertificateBatch) => void; voice?: boolean; disabled?: boolean;
}) {
  return <div className="grid gap-4 sm:grid-cols-2">
    <div className="space-y-1.5 sm:col-span-2"><label htmlFor="batch-purpose" className="text-sm font-medium">Certificate purpose</label>
      <Select value={value.purpose} onValueChange={(purpose) => { const selected = CERTIFICATE_PURPOSES.find((p) => p.id === purpose); if (selected) onChange({ ...value, purpose: selected.id }); }}>
        <SelectTrigger id="batch-purpose" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CERTIFICATE_PURPOSES.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
    <div className="space-y-1.5 sm:col-span-2"><label htmlFor="batch-title" className="text-sm font-medium">Certificate title</label>
      {voice ? <VoiceInput field="certificate title" value={title} onChange={onTitle} maxLength={160} disabled={disabled}>
        <Input id="batch-title" required value={title} maxLength={160} placeholder={purposeFor(value.purpose).example} onChange={(e) => onTitle(e.target.value)} aria-describedby="batch-title-help" />
      </VoiceInput> : <Input id="batch-title" required value={title} maxLength={160} placeholder={purposeFor(value.purpose).example} onChange={(e) => onTitle(e.target.value)} aria-describedby="batch-title-help" />}
      <p id="batch-title-help" className="text-xs text-muted-foreground">Name of the programme, course or award — not a person's name.</p>
    </div>
    <div className="min-w-0 space-y-1.5"><label htmlFor="batch-issue" className="text-sm font-medium">Issue date</label>
      <Input id="batch-issue" required type="date" value={value.issueDate} onChange={(e) => onChange({ ...value, issueDate: e.target.value })} />
    </div>
    <div className="min-w-0 space-y-1.5"><label htmlFor="batch-valid" className="text-sm font-medium">Valid until <span className="font-normal text-muted-foreground">(optional)</span></label>
      <Input id="batch-valid" type="date" min={value.issueDate} value={value.validUntil ?? ""} onChange={(e) => onChange({ ...value, validUntil: e.target.value || null })} aria-describedby="batch-valid-help" />
      <p id="batch-valid-help" className="text-xs text-muted-foreground">Leave blank if there is no expiry.</p>
    </div>
  </div>;
}