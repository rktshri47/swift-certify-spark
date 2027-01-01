import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LoaderCircle, Pencil, UsersRound } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getEventGroups, renameEventGroup, setPersonGroup } from "@/lib/groups.functions";

function useEventGroups(eventId: string) {
  const load = useServerFn(getEventGroups);
  return useQuery({ queryKey: ["event-groups", eventId], queryFn: () => load({ data: { eventId } }) });
}
const LOAD_FAILED = "Groups could not be loaded. Only organization admins and event managers can open them.";

/** All groups of the event with their people. "Show people" filters the list behind it. */
export function GroupsDialog({ eventId, onClose, onShow, onDone }: { eventId: string; onClose: () => void; onShow: (code: string) => void; onDone: () => void }) {
  const q = useEventGroups(eventId); const qc = useQueryClient(); const rename = useServerFn(renameEventGroup);
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  const save = useMutation({
    mutationFn: (v: { id: string; name: string }) => rename({ data: { eventId, groupId: v.id, name: v.name } }),
    onSuccess: (r) => { if (!r.ok) { toast.error(r.message); return; } toast.success("Group name changed."); setEdit(null); void qc.invalidateQueries({ queryKey: ["event-groups", eventId] }); onDone(); },
    onError: () => toast.error("Please write a group name of 2 to 60 letters."),
  });
  return <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="max-w-lg">
    <DialogHeader><DialogTitle>Groups{q.data ? ` (${q.data.groups.length})` : ""}</DialogTitle><DialogDescription>To move a person, open their three-dot menu and choose Group.</DialogDescription></DialogHeader>
    {q.isPending ? <LoaderCircle className="mx-auto animate-spin text-muted-foreground" /> : q.isError ? <p role="alert" className="text-sm text-destructive">{LOAD_FAILED}</p>
      : q.data.groups.length === 0 ? <p className="text-sm text-muted-foreground">No groups yet. People make them from My account after registering.</p>
      : <ul className="divide-y rounded-2xl border">{q.data.groups.map((g) => <li key={g.id} className="p-3 text-sm">
        {edit?.id === g.id ? <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(edit); }}><Input aria-label="Group name" autoFocus required minLength={2} maxLength={60} value={edit.name} onChange={(e) => setEdit({ id: g.id, name: e.target.value })} /><Button type="submit" size="sm" disabled={save.isPending}>Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></form>
          : <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"><div className="min-w-0"><p className="break-words font-semibold">{g.name}</p><p className="text-xs tabular-nums text-muted-foreground">{g.code} · {g.members.length} of {q.data.maxSize}</p></div>
            <div className="flex shrink-0 items-center"><Button size="sm" variant="ghost" onClick={() => onShow(g.code)}>Show people</Button><Button size="icon" variant="ghost" className="size-8" aria-label={`Rename ${g.name}`} onClick={() => setEdit({ id: g.id, name: g.name })}><Pencil /></Button></div></div>}
        <p className="mt-1 break-words text-xs text-muted-foreground">{g.members.map((m) => `${m.name}${m.lead ? " (Lead)" : ""}`).join(", ")}</p>
      </li>)}</ul>}
  </DialogContent></Dialog>;
}

const NEW = "new", NONE = "none";
/** Puts one person into a group, starts a new one for them, or takes them out. */
export function PersonGroupDialog({ eventId, person, onClose, onDone }: { eventId: string; person: { id: string; name: string; groupId: string | null; certificateIssued: boolean }; onClose: () => void; onDone: (note: string) => void }) {
  const q = useEventGroups(eventId); const qc = useQueryClient(); const set = useServerFn(setPersonGroup);
  const [to, setTo] = useState(person.groupId ?? NONE); const [name, setName] = useState("");
  const run = useMutation({
    mutationFn: () => set({ data: { eventId, participantId: person.id, to: to === NONE ? { kind: "none" } : to === NEW ? { kind: "new", name: name.trim() ? name : null } : { kind: "group", groupId: to } } }),
    onSuccess: (r) => { if (!r.ok) return; void qc.invalidateQueries({ queryKey: ["event-groups", eventId] }); onDone(to === NONE ? `${person.name} is not in a group now.` : `Group saved for ${person.name}.`); onClose(); },
  });
  const problem = run.data && !run.data.ok ? run.data.message : run.isError ? "This could not be saved. Please check the name and try again." : "";
  return <Dialog open onOpenChange={(o) => { if (!o && !run.isPending) onClose(); }}><DialogContent className="max-w-sm">
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run.mutate(); }}>
      <DialogHeader><DialogTitle>Group</DialogTitle><DialogDescription>{person.name}{person.certificateIssued ? ". Their certificate is already issued, so it will not change." : ""}</DialogDescription></DialogHeader>
      {q.isPending ? <LoaderCircle className="mx-auto animate-spin text-muted-foreground" /> : q.isError ? <p role="alert" className="text-sm text-destructive">{LOAD_FAILED}</p> : <>
        <Select value={to} onValueChange={setTo}><SelectTrigger aria-label="Group"><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value={NONE}>No group</SelectItem><SelectItem value={NEW}>New group…</SelectItem>
          {q.data.groups.map((g) => <SelectItem key={g.id} value={g.id} disabled={g.id !== person.groupId && g.members.length >= q.data.maxSize}>{g.name} · {g.code} · {g.members.length}/{q.data.maxSize}</SelectItem>)}
        </SelectContent></Select>
        {to === NEW && <div><Label htmlFor="new-group">Group name (optional)</Label><Input id="new-group" className="mt-1.5" maxLength={60} placeholder={`${person.name}'s Group`} value={name} onChange={(e) => setName(e.target.value)} /></div>}
      </>}
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <DialogFooter><Button type="button" variant="ghost" disabled={run.isPending} onClick={onClose}>Cancel</Button><Button type="submit" disabled={run.isPending || !q.data || to === (person.groupId ?? NONE)}>{run.isPending ? <LoaderCircle className="animate-spin" /> : <UsersRound />}Save</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
