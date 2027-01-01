import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, Info, LoaderCircle, MessageCircle, Pencil, Plus, RefreshCw, UserRoundX, UsersRound } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MyRegistration } from "@/lib/certificate.functions";
import { groupInviteUrl, groupInviteWhatsapp } from "@/lib/groups";
import { createMyGroup, leaveMyGroup, renameMyGroup, resetMyGroupLink } from "@/lib/groups.functions";

export type GroupAct = "create" | "rename" | "reset" | "leave";
type OnAct = (act: GroupAct) => void;

/** The group of one registration in My account: start one, or see it and invite people. Nothing shows when the event has no groups. */
export function GroupStep({ reg, onAct }: { reg: MyRegistration; onAct: OnAct }) {
  const { step, mine, waiting, maxSize, locked } = reg.group;
  if (step === "off" || (step === "closed" && !waiting)) return null;
  if (step === "fee") return <p className="flex w-full items-start gap-1.5 text-xs text-muted-foreground"><UsersRound className="mt-px size-3.5 shrink-0" /><span className="min-w-0 break-words">{waiting ? `You join "${waiting}" as soon as the fee is paid, if a place is still free.` : "Pay the fee to make or join a group."}</span></p>;
  if (!mine) return <>
    {waiting && <p role="status" className="flex w-full items-start gap-1.5 text-xs text-destructive"><Info className="mt-px size-3.5 shrink-0" /><span className="min-w-0 break-words">You could not be added to "{waiting}". It is full or closed now.{step === "create" ? " Make your own group or ask for another link." : " Please contact the organizer."}</span></p>}
    {step === "create" && <Button size="sm" variant="soft" onClick={() => onAct("create")}><Plus />Create group</Button>}
  </>;
  const places = maxSize - mine.members.length;
  return <div className="w-full rounded-2xl border bg-muted/40 p-3 text-sm">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="min-w-0"><p className="break-words font-semibold">{mine.name}</p>
        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{mine.code} · {mine.members.length} of {maxSize}</p></div>
      {!locked && places > 0 && <Button asChild size="sm" variant="soft"><a href={groupInviteWhatsapp({ name: mine.name, eventTitle: reg.eventTitle, url: groupInviteUrl(window.location.origin, mine.token) })} target="_blank" rel="noopener noreferrer"><MessageCircle />Invite</a></Button>}
    </div>
    <p className="mt-2 break-words text-xs text-muted-foreground">{mine.members.map((m) => `${m.name}${m.lead ? " (Lead)" : ""}`).join(", ")}</p>
  </div>;
}

/** Group actions that sit in the row's three-dot menu. */
export function GroupMenuItems({ reg, onAct }: { reg: MyRegistration; onAct: OnAct }) {
  const { mine, locked, canSwitch } = reg.group;
  if (!mine || locked) return null;
  async function copy() {
    if (!mine) return;
    try { await navigator.clipboard.writeText(groupInviteUrl(window.location.origin, mine.token)); toast.success("Group link copied."); }
    catch { toast.error("Could not copy. Use the Invite button instead."); }
  }
  return <><DropdownMenuSeparator />
    <DropdownMenuItem onSelect={() => void copy()}><Copy />Copy group link</DropdownMenuItem>
    {mine.lead && <DropdownMenuItem onSelect={() => onAct("rename")}><Pencil />Rename group</DropdownMenuItem>}
    {mine.lead && <DropdownMenuItem onSelect={() => onAct("reset")}><RefreshCw />New group link</DropdownMenuItem>}
    {canSwitch && <DropdownMenuItem onSelect={() => onAct("leave")}><UserRoundX />Leave group</DropdownMenuItem>}</>;
}

const TEXT: Record<GroupAct, { title: string; note: string; go: string; done: string }> = {
  create: { title: "Create group", note: "You become the lead. You can change the name later.", go: "Create group", done: "Your group is ready. Invite people on WhatsApp." },
  rename: { title: "Rename group", note: "The group code stays the same.", go: "Save name", done: "Group name changed." },
  reset: { title: "Make a new link?", note: "The old link stops working. People already in the group stay.", go: "Make new link", done: "New link is ready. The old one no longer works." },
  leave: { title: "Leave this group?", note: "Your registration stays. You can join another group or make a new one.", go: "Leave group", done: "You left the group." },
};

export function GroupDialog({ reg, act, onClose, onDone }: { reg: MyRegistration; act: GroupAct; onClose: () => void; onDone: () => void }) {
  const suggested = `${reg.name.trim().slice(0, 45).trim()}'s Group`;
  const [name, setName] = useState(act === "rename" ? reg.group.mine?.name ?? "" : suggested);
  const create = useServerFn(createMyGroup); const rename = useServerFn(renameMyGroup); const reset = useServerFn(resetMyGroupLink); const leave = useServerFn(leaveMyGroup);
  const run = useMutation({
    mutationFn: () => {
      const participantId = reg.participantId;
      // An unchanged suggestion is left to the server, which numbers it when somebody else already has it.
      if (act === "create") return create({ data: { participantId, name: name.trim() && name.trim() !== suggested ? name : null } });
      if (act === "rename") return rename({ data: { participantId, name } });
      return act === "reset" ? reset({ data: { participantId } }) : leave({ data: { participantId } });
    },
    onSuccess: (r) => { if (r.ok) { toast.success(TEXT[act].done); onDone(); } },
  });
  const t = TEXT[act]; const named = act === "create" || act === "rename";
  const problem = run.data && !run.data.ok ? run.data.message : run.isError ? "This could not be saved. Please check the name and try again." : "";
  return <Dialog open onOpenChange={(open) => { if (!open && !run.isPending) onClose(); }}><DialogContent className="max-w-sm">
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run.mutate(); }}>
      <DialogHeader><DialogTitle>{t.title}</DialogTitle><DialogDescription>{t.note}{act === "leave" && reg.group.mine?.lead && reg.group.mine.members.length > 1 ? " The next member becomes the lead." : ""}</DialogDescription></DialogHeader>
      {named && <div><Label htmlFor="group-name">Group name</Label><Input id="group-name" className="mt-1.5" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>}
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <DialogFooter><Button type="button" variant="ghost" disabled={run.isPending} onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={act === "leave" ? "destructive" : "default"} disabled={run.isPending}>{run.isPending && <LoaderCircle className="animate-spin" />}{t.go}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
