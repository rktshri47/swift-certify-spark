import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, LoaderCircle, Share2, UserPlus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { getEventFeeOptions, spotRegister } from "@/lib/staff-data.functions";
import { addSpotParticipant } from "@/lib/offlineScanner";
import { feeFor } from "@/lib/event-fees";

type Pay = "cash" | "upi" | "exempt" | "pending";
function normMobile(v: string) {
  let m = v.replace(/[\s\-().]/g, "");
  if (/^0\d{10}$/.test(m)) m = m.slice(1);
  if (/^91\d{10}$/.test(m)) m = `+${m}`;
  if (/^[6-9]\d{9}$/.test(m)) m = `+91${m}`;
  return m;
}
const empty = { name: "", mobile: "", email: "", organization: "", category: "" };

/** Counter desk: register a walk-in in a few seconds, take the fee and let them in. */
export function SpotRegistration({ eventId, disabled, onDone, className = "" }: { eventId: string; disabled?: boolean; onDone: () => void; className?: string }) {
  const run = useServerFn(spotRegister);
  const fees = useQuery({ queryKey: ["event-fee-options", eventId], queryFn: () => getEventFeeOptions({ data: { eventId } }), enabled: !!eventId }).data;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [pay, setPay] = useState<Pay>("cash");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState<{ name: string; id: string; mobile: string; text: string } | null>(null);
  const paid = !!fees?.isPaid;
  const amount = paid ? feeFor({ ...fees!, category: f.category || null }).amount : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const mobile = normMobile(f.mobile); const email = f.email.trim().toLowerCase();
    if (f.name.trim().length < 2) return setMsg("Please enter the name.");
    if (!/^\+[1-9]\d{7,14}$/.test(mobile)) return setMsg("Please enter a valid mobile number.");
    if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return setMsg("Please check the email.");
    if (paid && fees!.tiers.length && !f.category) return setMsg("Please choose a fee category.");
    if (!navigator.onLine) return setMsg("Internet is needed for new registrations. Please connect and try again.");
    setBusy(true);
    try {
      const r = await run({ data: { eventId, name: f.name.trim(), mobile, email: email || null, organization: f.organization.trim() || null, category: paid ? f.category || null : null, payment: paid ? pay : "exempt" } });
      if (!r.ok) return setMsg(r.message);
      await addSpotParticipant({ id: r.certificateId, eventId, certificateId: r.certificateId, name: f.name.trim(), mobileSuffix: mobile.slice(-4), checkinStatus: r.checkedIn, checkedInAt: r.checkedIn ? r.checkedInAt : undefined, organization: f.organization.trim() || undefined, role: "participant", feeDue: r.feeDue, feeCategory: f.category || undefined, complimentary: r.complimentary });
      const text = r.checkedIn ? (r.amount ? `₹${r.amount} received. Entry approved.` : "Entry approved.") : `Registered. ₹${r.feeDue} still to collect.`;
      setDone({ name: f.name.trim(), id: r.certificateId, mobile, text });
      setF(empty); setPay("cash"); onDone();
    } catch { setMsg("Could not register. Please try again."); } finally { setBusy(false); }
  }

  const passUrl = done ? `${window.location.origin}/pass/${done.id}` : "";
  const wa = done ? `https://wa.me/${done.mobile.replace("+", "")}?text=${encodeURIComponent(`Hello ${done.name}, your entry pass: ${passUrl}`)}` : "";

  return <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setMsg(""); setDone(null); } }}>
    <DialogTrigger asChild><Button size="lg" variant="secondary" className={className} disabled={disabled}><UserPlus />Walk-in</Button></DialogTrigger>
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>Walk-in registration</DialogTitle></DialogHeader>
      {done ? <div className="grid gap-3">
        <div className="flex items-center gap-2 text-primary"><CheckCircle2 className="size-7" /><strong className="text-lg">{done.text}</strong></div>
        <p className="text-xl font-bold">{done.name}</p>
        <p className="font-mono text-sm text-muted-foreground">{done.id}</p>
        <Button asChild variant="outline"><a href={wa} target="_blank" rel="noreferrer"><Share2 />Send pass on WhatsApp</a></Button>
        <Button onClick={() => setDone(null)}><UserPlus />Register next person</Button>
      </div> : <form onSubmit={(e) => void submit(e)} className="grid gap-3">
        <div className="grid gap-1"><Label htmlFor="sp-name">Full name</Label><Input id="sp-name" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="grid gap-1"><Label htmlFor="sp-mobile">Mobile</Label><Input id="sp-mobile" inputMode="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></div>
        <div className="grid gap-1"><Label htmlFor="sp-email">Email (optional)</Label><Input id="sp-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="grid gap-1"><Label htmlFor="sp-org">College / organization (optional)</Label><Input id="sp-org" value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} /></div>
        {paid && <div className="grid gap-3 rounded-2xl border p-3">
          {fees!.tiers.length > 0 && <div className="grid gap-1"><Label htmlFor="sp-cat">Fee category</Label>
            <select id="sp-cat" className="h-10 rounded-md border bg-background px-2 text-sm" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              <option value="">Choose…</option>
              {fees!.tiers.map((t) => <option key={t.name} value={t.name}>{t.name} — ₹{feeFor({ ...fees!, category: t.name }).amount}</option>)}
            </select></div>}
          <div className="grid grid-cols-2 gap-2">
            {([["cash", "Cash received"], ["upi", "UPI received"], ["exempt", "Complimentary"], ["pending", "Pay later"]] as [Pay, string][]).map(([id, label]) =>
              <Button key={id} type="button" variant={pay === id ? "default" : "outline"} onClick={() => setPay(id)}>{label}</Button>)}
          </div>
          <p className="text-sm font-medium">{pay === "exempt" ? "No fee." : pay === "pending" ? `₹${amount} to collect later — entry not yet approved.` : `Collect ₹${amount}`}</p>
        </div>}
        <Button type="submit" size="lg" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{pay === "pending" && paid ? "Register" : "Register & allow entry"}</Button>
        {msg && <p role="status" className="text-sm text-destructive">{msg}</p>}
      </form>}
    </DialogContent>
  </Dialog>;
}
