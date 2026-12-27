import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BadgeCheck, LoaderCircle, Pencil } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getOrgProfile, updateOrgProfile } from "@/lib/org-profile.functions";

export function EditOrgButton({ organizationId }: { organizationId: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Pencil />Rename</Button>
    {open && <EditOrgDialog organizationId={organizationId} onClose={() => setOpen(false)} />}
  </>;
}

export function EditOrgDialog({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const fetchIt = useServerFn(getOrgProfile), save = useServerFn(updateOrgProfile);
  const q = useQuery({ queryKey: ["org-profile", organizationId], queryFn: () => fetchIt({ data: { organizationId } }) });
  const [f, setF] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = q.data; const name = f ?? d?.name ?? "";
  return <Dialog open onOpenChange={(o) => !o && onClose()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Organization details</DialogTitle>
        <DialogDescription>Changing the name updates it everywhere. Old events, certificates and shared links keep working.</DialogDescription></DialogHeader>
      {!d ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading…</p> :
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
          try { await save({ data: { organizationId, name } }); toast.success("Organization details saved."); qc.invalidateQueries(); onClose(); }
          catch (x) { toast.error(x instanceof Error ? x.message : "Could not save."); } finally { setBusy(false); } }}>
          <label className="block text-sm">Organization name<Input required value={name} onChange={(e) => setF(e.target.value)} /></label>
          <div className="rounded-2xl border bg-muted/40 p-3 text-sm">
            <p className="flex items-center gap-1 font-medium"><BadgeCheck className="size-4 text-primary" />Verified contact</p>
            <p className="mt-1 break-all text-muted-foreground">{d.email}</p>
            <p className="text-muted-foreground">{d.mobile}</p>
            <p className="mt-1 text-xs text-muted-foreground">Confirmed when the organization was created, so it cannot be changed here.</p>
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} type="submit">Save</Button></div>
        </form>}
    </DialogContent>
  </Dialog>;
}
