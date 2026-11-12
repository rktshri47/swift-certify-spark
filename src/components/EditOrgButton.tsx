import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LoaderCircle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getOrgProfile, updateOrgProfile } from "@/lib/org-profile.functions";

export function EditOrgButton({ organizationId }: { organizationId: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Pencil />Edit details</Button>
    {open && <EditOrgDialog organizationId={organizationId} onClose={() => setOpen(false)} />}
  </>;
}

function EditOrgDialog({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const fetchIt = useServerFn(getOrgProfile), save = useServerFn(updateOrgProfile);
  const q = useQuery({ queryKey: ["org-profile", organizationId], queryFn: () => fetchIt({ data: { organizationId } }) });
  const [f, setF] = useState<{ name: string; email: string; mobile: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const v = f ?? (q.data ? { name: q.data.name, email: q.data.email, mobile: q.data.mobile } : null);
  return <Dialog open onOpenChange={(o) => !o && onClose()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Organization details</DialogTitle>
        <DialogDescription>Changing the name updates it everywhere. Old events, certificates and shared links keep working.</DialogDescription></DialogHeader>
      {!v ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading…</p> :
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
          try { await save({ data: { organizationId, ...v } }); toast.success("Organization details saved."); qc.invalidateQueries(); onClose(); }
          catch (x) { toast.error(x instanceof Error ? x.message : "Could not save."); } finally { setBusy(false); } }}>
          <label className="block text-sm">Organization name<Input required value={v.name} onChange={(e) => setF({ ...v, name: e.target.value })} /></label>
          <label className="block text-sm">Contact email<Input required type="email" value={v.email} onChange={(e) => setF({ ...v, email: e.target.value })} /></label>
          <label className="block text-sm">Contact mobile<Input required value={v.mobile} onChange={(e) => setF({ ...v, mobile: e.target.value })} /></label>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} type="submit">Save</Button></div>
        </form>}
    </DialogContent>
  </Dialog>;
}
