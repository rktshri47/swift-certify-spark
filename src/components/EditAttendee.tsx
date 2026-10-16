import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { updateParticipantByStaff } from "@/lib/staff-data.functions";
import { useAutoLocalName } from "@/hooks/use-auto-local-name";
import { RoleFields, type RoleValue } from "@/components/RoleFields";
import type { ParticipantRole } from "@/lib/participant-roles";

export type EditablePerson = { id: string; name: string; localName: string | null; mobile: string; email: string; organization: string | null; designation: string | null; certificateIssued: boolean; role: string; roleDetail: string | null; certificateEnabled: boolean };

export function EditAttendee({ person, eventId, onDone }: { person: EditablePerson; eventId: string; onDone: (note: string) => void }) {
  const save = useServerFn(updateParticipantByStaff);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [f, setF] = useState(person);
  const initRole = (): RoleValue => ({ role: person.role as ParticipantRole, roleDetail: person.roleDetail ?? "", certificateEnabled: person.certificateEnabled });
  const [rv, setRv] = useState<RoleValue>(initRole);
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
      const r = await save({ data: { participantId: person.id, name: f.name.trim(), nameLocal: auto.needed ? localValue.trim() || null : (f.localName?.trim() || null), mobile, email: f.email.trim(), organization: f.organization?.trim() || null, designation: f.designation?.trim() || null, role: rv.role, roleDetail: rv.roleDetail.trim() || null, certificateEnabled: rv.certificateEnabled } });
      if (!r.ok) return setMsg(r.message);
      setOpen(false); onDone(r.reissued ? "Saved. The certificate now shows the corrected name." : "Attendee details saved.");
    } catch { setMsg("Please check the mobile number and email, then try again."); } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setF(person); setRv(initRole()); setMsg(""); setForce(false); auto.reset(); } }}>
    <DialogTrigger asChild><Button size="sm" variant="ghost" aria-label={`Edit ${person.name}`}><Pencil />Edit</Button></DialogTrigger>
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>Edit attendee</DialogTitle></DialogHeader>
      <form className="space-y-3" onSubmit={submit}>
        {person.certificateIssued && <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">This person already has a certificate. If you change the name, their certificate will show the new name. The certificate number stays the same.</p>}
        <div className="space-y-1"><Label htmlFor="ea-name">Name (English)</Label><Input id="ea-name" required minLength={2} value={f.name} onChange={set("name")} /></div>
        {auto.needed && <div className="space-y-1"><div className="flex items-center justify-between"><Label htmlFor="ea-local">Name in {auto.languageName}</Label><Button type="button" size="sm" variant="ghost" className="h-7 text-xs" disabled={auto.busy || f.name.trim().length < 2} onClick={() => { setForce(true); auto.regenerate(); }}>Write again</Button></div><Input id="ea-local" value={localValue} placeholder={auto.busy ? "Writing…" : "Fills in automatically"} onChange={(e) => auto.setLocal(e.target.value)} /><p className="text-xs text-muted-foreground">{auto.busy ? "Writing the name…" : "Changes automatically when you correct the English name. You can also correct it here."}</p></div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="ea-mobile">Mobile</Label><Input id="ea-mobile" required value={f.mobile} onChange={set("mobile")} /></div>
          <div className="space-y-1"><Label htmlFor="ea-email">Email</Label><Input id="ea-email" type="email" required value={f.email} onChange={set("email")} /></div>
          <div className="space-y-1"><Label htmlFor="ea-org">Organization / school</Label><Input id="ea-org" value={f.organization ?? ""} onChange={set("organization")} /></div>
          <div className="space-y-1"><Label htmlFor="ea-des">Designation / class</Label><Input id="ea-des" value={f.designation ?? ""} onChange={set("designation")} /></div>
        </div>
        <RoleFields idPrefix="ea" value={rv} onChange={setRv} />
        {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy && <LoaderCircle className="animate-spin" />}Save changes</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
