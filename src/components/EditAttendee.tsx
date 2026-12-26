import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Pencil } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { removeParticipantPhoto, uploadParticipantPhoto, updateParticipantByStaff } from "@/lib/staff-data.functions";
import { useAutoLocalName } from "@/hooks/use-auto-local-name";
import { RoleFields, type RoleValue } from "@/components/RoleFields";
import { FeeFields, type FeeValue } from "@/components/FeeFields";
import type { ParticipantRole } from "@/lib/participant-roles";

export type EditablePerson = { id: string; name: string; localName: string | null; mobile: string; email: string; organization: string | null; designation: string | null; guardianName?: string | null; certificateIssued: boolean; role: string; roleDetail: string | null; certificateEnabled: boolean; hasPhoto?: boolean; paymentStatus?: string; feeCategory?: string | null };

export function EditAttendee({ person, eventId, onDone, dialogOnly = false, onClose }: { person: EditablePerson; eventId: string; onDone: (note: string) => void; dialogOnly?: boolean; onClose?: () => void }) {
  const save = useServerFn(updateParticipantByStaff);
  const [open, setOpen] = useState(dialogOnly); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [f, setF] = useState(person);
  const initRole = (): RoleValue => ({ role: person.role as ParticipantRole, roleDetail: person.roleDetail ?? "", certificateEnabled: person.certificateEnabled });
  const [rv, setRv] = useState<RoleValue>(initRole);
  const initFee = (): FeeValue => ({ category: person.feeCategory ?? "", status: person.paymentStatus === "exempt" ? "exempt" : person.paymentStatus === "paid" ? "paid" : "pending" });
  const [fee, setFee] = useState<FeeValue>(initFee);
  const badLocal = !person.localName?.trim() || /\?/.test(person.localName);
  const [force, setForce] = useState(false);
  const changed = f.name.trim() !== person.name.trim() || badLocal || force;
  const auto = useAutoLocalName(eventId, changed ? f.name : "", open);
  const localValue = changed || auto.edited ? auto.local : (f.localName ?? "");
  const set = (k: keyof EditablePerson) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    let mobile = f.mobile.replace(/[\s\-().]/g, "");
    if (/^[6-9]\d{9}$/.test(mobile)) mobile = `+91${mobile}`;
    try {
      const r = await save({ data: { participantId: person.id, name: f.name.trim(), nameLocal: auto.needed ? localValue.trim() || null : (f.localName?.trim() || null), mobile, email: f.email.trim(), organization: f.organization?.trim() || null, designation: f.designation?.trim() || null, guardianName: f.guardianName?.trim() || null, role: rv.role, roleDetail: rv.roleDetail.trim() || null, certificateEnabled: rv.certificateEnabled, fee: { category: fee.category || null, status: fee.status } } });
      if (!r.ok) return setMsg(r.message);
      setOpen(false); onDone(r.reissued ? "Saved. The certificate now shows the corrected name." : "Attendee details saved."); onClose?.();
    } catch { setMsg("Please check the mobile number and email, then try again."); } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setF(person); setRv(initRole()); setFee(initFee()); setMsg(""); setForce(false); auto.reset(); } else { onClose?.(); } }}>
    {!dialogOnly && <DialogTrigger asChild><Button size="sm" variant="ghost" aria-label={`Edit ${person.name}`}><Pencil />Edit</Button></DialogTrigger>}
    <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-lg p-0">
      <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12"><DialogTitle>Edit attendee</DialogTitle></DialogHeader>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {person.certificateIssued && <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">This person already has a certificate. If you change the name, their certificate will show the new name. The certificate number stays the same. Guardian, organization and designation are fixed after issue.</p>}
        <div className="space-y-1"><Label htmlFor="ea-name">Name (English)</Label><Input id="ea-name" required minLength={2} value={f.name} onChange={set("name")} /></div>
        {auto.needed && <div className="space-y-1"><div className="flex items-center justify-between"><Label htmlFor="ea-local">Name in {auto.languageName}</Label><Button type="button" size="sm" variant="ghost" className="h-7 text-xs" disabled={auto.busy || f.name.trim().length < 2} onClick={() => { setForce(true); auto.regenerate(); }}>Write again</Button></div><Input id="ea-local" value={localValue} placeholder={auto.busy ? "Writing…" : "Fills in automatically"} onChange={(e) => auto.setLocal(e.target.value)} /><p className="text-xs text-muted-foreground">{auto.busy ? "Writing the name…" : "Changes automatically when you correct the English name. You can also correct it here."}</p></div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="ea-mobile">Mobile (optional)</Label><Input id="ea-mobile" inputMode="tel" value={f.mobile} onChange={set("mobile")} /></div>
          <div className="space-y-1"><Label htmlFor="ea-email">Email (optional)</Label><Input id="ea-email" type="email" value={f.email} onChange={set("email")} /></div>
          <div className="space-y-1"><Label htmlFor="ea-org">Organization / school</Label><Input id="ea-org" disabled={person.certificateIssued} value={f.organization ?? ""} onChange={set("organization")} /></div>
          <div className="space-y-1"><Label htmlFor="ea-des">Designation / class</Label><Input id="ea-des" disabled={person.certificateIssued} value={f.designation ?? ""} onChange={set("designation")} /></div>
        </div>
        <div className="space-y-1"><Label htmlFor="ea-guardian">Father / Guardian name (optional)</Label><Input id="ea-guardian" maxLength={120} disabled={person.certificateIssued} value={f.guardianName ?? ""} onChange={set("guardianName")} /></div>
        <FeeFields idPrefix="ea" eventId={eventId} value={fee} onChange={setFee} />
        <RoleFields idPrefix="ea" value={rv} onChange={setRv} />
        <PhotoField participantId={person.id} hasPhoto={!!person.hasPhoto} onDone={onDone} />
        </div>
        <div className="shrink-0 space-y-2 border-t bg-background px-5 py-3">
        {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy && <LoaderCircle className="animate-spin" />}Save changes</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85).split(",")[1]!;
}

function PhotoField({ participantId, hasPhoto, onDone }: { participantId: string; hasPhoto: boolean; onDone: (note: string) => void }) {
  const upload = useServerFn(uploadParticipantPhoto); const remove = useServerFn(removeParticipantPhoto);
  const [busy, setBusy] = useState(false); const [note, setNote] = useState("");
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
    setBusy(true); setNote("");
    try { const r = await upload({ data: { participantId, contentType: "image/jpeg", base64: await shrink(file) } }); setNote(r.ok ? "Photo saved. It now shows on the entry pass." : r.message); if (r.ok) onDone("Photo saved on the entry pass."); }
    catch { setNote("The photo could not be used. Try another picture."); } finally { setBusy(false); }
  }
  return <div className="space-y-1 rounded-2xl border p-3">
    <Label htmlFor="ea-photo">Photo for entry pass (optional)</Label>
    <div className="flex flex-wrap items-center gap-2">
      <Input id="ea-photo" type="file" accept="image/*" capture="user" disabled={busy} onChange={(e) => void pick(e)} className="min-w-0 flex-1" />
      {busy && <LoaderCircle className="size-4 animate-spin" />}
      {hasPhoto && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={async () => { await remove({ data: { participantId } }); onDone("Photo removed."); }}>Remove photo</Button>}
    </div>
    <p className="text-xs text-muted-foreground">{note || (hasPhoto ? "A photo is already on the pass. Choose a new one to replace it." : "If there is no photo, the pass shows the name's first letters.")}</p>
  </div>;
}
