import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Mail } from "@/components/icons";
import { toast } from "sonner";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { getPaperInvite, sendPaperInvites } from "@/lib/abstract.functions";

/** Menu items that tell registered people where to send their paper. Shown only while the paper call is open. */
export function PaperInviteItems({ eventId, showClosed = false }: { eventId: string; showClosed?: boolean }) {
  const key = ["paper-invite", eventId];
  const q = useQuery({ queryKey: key, queryFn: () => getPaperInvite({ data: { eventId } }), retry: false, staleTime: 60_000, enabled: Boolean(eventId) });
  const qc = useQueryClient();
  const info = q.data;
  if (!info?.open) return showClosed ? <DropdownMenuItem disabled>Paper submission is closed</DropdownMenuItem> : null;
  if (!info.published) return <DropdownMenuItem disabled>Paper invite works after you publish</DropdownMenuItem>;
  const link = `${window.location.origin}/events/${info.slug}/abstract`;
  const last = info.deadline ? new Date(info.deadline).toLocaleDateString("en-IN", { dateStyle: "long" }) : "";
  async function copy() {
    const msg = `"${info!.title}" के लिए शोध-सार (Abstract) आमंत्रित हैं।${last ? `\nअंतिम तिथि: ${last}` : ""}\nयहाँ भेजें: ${link}\nटाइप करें या Word फ़ाइल अपलोड करें।`;
    try { await navigator.clipboard.writeText(msg); toast.success("Notice copied. Paste it in your WhatsApp group."); } catch { toast.error("Could not copy. Please try again."); }
  }
  async function email() {
    if (!window.confirm(`Email the paper link to ${info!.pending} registered ${info!.pending === 1 ? "person" : "people"} who have not sent a paper yet?`)) return;
    const t = toast.loading("Sending invites…");
    try { const r = await sendPaperInvites({ data: { eventId } }); toast[r.ok ? "success" : "error"](r.message, { id: t }); void qc.invalidateQueries({ queryKey: key }); }
    catch { toast.error("Could not send the invites. Please try again.", { id: t }); }
  }
  return <>
    <DropdownMenuItem onSelect={() => void copy()}><Copy />Copy paper notice</DropdownMenuItem>
    <DropdownMenuItem disabled={!info.pending} onSelect={() => void email()}><Mail />Email paper invite{info.pending ? ` (${info.pending})` : ""}</DropdownMenuItem>
  </>;
}
