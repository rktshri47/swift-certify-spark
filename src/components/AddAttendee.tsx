import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, LoaderCircle, Share2, Ticket, UserPlus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { importParticipants } from "@/lib/staff-data.functions";
import { passOnWhatsapp } from "@/lib/person-message";
import { useAutoLocalName } from "@/hooks/use-auto-local-name";
import { RoleFields, type RoleValue } from "@/components/RoleFields";
import { FeeFields, type FeeValue } from "@/components/FeeFields";

function normMobile(v: string) {
  let m = v.replace(/[\s\-().]/g, "");
  if (/^0\d{10}$/.test(m)) m = m.slice(1);
  if (/^91\d{10}$/.test(m)) m = `+${m}`;
  if (/^[6-9]\d{9}$/.test(m)) m = `+91${m}`;
  return m;
}

export function AddAttendee({ eventId, draft, openRequest = 0, onDone }: { eventId: string; /** Goes up by one each time the form is asked for from outside. */ openRequest?: number; /** Passes of a draft event open only after publishing. */ draft: boolean; onDone: () => void }) {
  const run = useServerFn(importParticipants);
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => { if (openRequest) setOpen(true); }, [openRequest]);
  const [done, setDone] = useState<{ name: string; mobile: string; id: string } | null>(null);
  const passUrl = done ? `${window.location.origin}/pass/${done.id}` : "";
  const [f, setF] = useState({ name: "", nameLocal: "", mobile: "", email: "", organization: "", guardianName: "", designation: "", attended: true });
  const auto = useAutoLocalName(eventId, f.name, open);
  const [rv, setRv] = useState<RoleValue>({ role: "participant", roleDetail: "", certificateEnabled: true });
  const [fee, setFee] = useState<FeeValue>({ category: "", status: "pending" });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const mobile = normMobile(f.mobile); const email = f.email.trim().toLowerCase();
    if (f.name.trim().length < 2) return setMsg("Please enter the name.");
    if (mobile && !/^\+[1-9]\d{7,14}$/.test(mobile)) return setMsg("Please enter a valid mobile number.");
    if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return setMsg("Please enter a valid email.");
    setBusy(true);
    try {
      const r = await run({ data: { eventId, source: "manual", markAttended: f.attended, rows: [{ name: f.name.trim(), nameLocal: auto.needed ? auto.local.trim() || null : null, mobile, email, organization: f.organization.trim() || null, guardianName: f.guardianName.trim() || null, designation: f.designation.trim() || null, userType: "delegate", role: rv.role, roleDetail: rv.roleDetail.trim() || null, certificateEnabled: rv.certificateEnabled, fee: { category: fee.category || null, status: fee.status } }] } });
      if (!r.ok) setMsg(r.message);
      else if (r.added) { if (r.certificateId) setDone({ name: f.name.trim(), mobile, id: r.certificateId }); else setMsg(`${f.name.trim()} has been added.`); setF({ name: "", nameLocal: "", mobile: "", email: "", organization: "", guardianName: "", designation: "", attended: f.attended }); auto.reset(); setRv({ role: "participant", roleDetail: "", certificateEnabled: true }); setFee({ category: "", status: "pending" }); onDone(); }
      else { setMsg(r.markedExisting ? "This person was already registered and is now marked attended." : "This person is already registered for this event."); onDone(); }
    } catch { setMsg("Could not add. Please try again."); } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setMsg(""); setDone(null); } }}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><UserPlus />Add</Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
      <DialogHeader><DialogTitle>Add a missed attendee</DialogTitle></DialogHeader>
      {done ? <div className="grid gap-3">
        <div role="status" className="flex items-center gap-2 text-primary"><CheckCircle2 className="size-7" /><strong className="text-lg">Added. Entry pass created</strong></div>
        <p className="text-xl font-bold">{done.name}</p>
        <p className="text-sm text-muted-foreground">{done.id}</p>
        {draft ? <p className="text-sm text-muted-foreground">The pass opens after you publish the event.</p> : <>
          <Button asChild variant="outline"><a href={passUrl} target="_blank" rel="noopener noreferrer"><Ticket />Open pass</a></Button>
          {done.mobile && <Button asChild variant="outline"><a href={passOnWhatsapp(done, passUrl)} target="_blank" rel="noopener noreferrer"><Share2 />Send on WhatsApp</a></Button>}</>}
        <Button onClick={() => setDone(null)}><UserPlus />Add next person</Button>
      </div> : <form onSubmit={(e) => void submit(e)} className="grid gap-3">
        <div className="grid gap-1"><Label htmlFor="aa-name">Name</Label><Input id="aa-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        {auto.needed && <div className="grid gap-1"><Label htmlFor="aa-local">Name in {auto.languageName}</Label><Input id="aa-local" value={auto.local} placeholder={auto.busy ? "Writing…" : "Fills in automatically"} onChange={(e) => auto.setLocal(e.target.value)} /><p className="text-xs text-muted-foreground">{auto.busy ? "Writing the name…" : "Filled in automatically. You can correct it if needed."}</p></div>}
        <div className="grid gap-1"><Label htmlFor="aa-mobile">Mobile (optional)</Label><Input id="aa-mobile" inputMode="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></div>
        <div className="grid gap-1"><Label htmlFor="aa-email">Email (optional)</Label><Input id="aa-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="grid gap-1"><Label htmlFor="aa-org">Organization (optional)</Label><Input id="aa-org" value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} /></div>
        <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Certificate details (optional)</summary><div className="mt-2 grid gap-3">
          <div className="grid gap-1"><Label htmlFor="aa-guardian">Father / Guardian name</Label><Input id="aa-guardian" maxLength={120} value={f.guardianName} onChange={(e) => setF({ ...f, guardianName: e.target.value })} /></div>
          <div className="grid gap-1"><Label htmlFor="aa-designation">Designation / class</Label><Input id="aa-designation" maxLength={120} value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></div>
          <p className="text-xs text-muted-foreground">Included details appear on the certificate and its verification copy.</p>
        </div></details>
        <FeeFields idPrefix="aa" eventId={eventId} value={fee} onChange={setFee} />
        <RoleFields idPrefix="aa" value={rv} onChange={setRv} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.attended} onChange={(e) => setF({ ...f, attended: e.target.checked })} />Mark as attended (eligible for certificate)</label>
        <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Add attendee</Button>
        {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
      </form>}
    </DialogContent>
  </Dialog>;
}
