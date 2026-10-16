import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, LoaderCircle, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getMyPhoto, removeMyPhoto, setMyPhoto } from "@/lib/profile-photo.functions";
import { shrinkPhoto } from "@/lib/photo-shrink";

export function AccountPhoto() {
  const get = useServerFn(getMyPhoto); const set = useServerFn(setMyPhoto); const del = useServerFn(removeMyPhoto);
  const q = useQuery({ queryKey: ["my-photo"], queryFn: () => get() });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const url = q.data?.url;

  async function pick(f: File | undefined) {
    if (!f) return; setBusy(true); setMsg("");
    try { const r = await set({ data: { contentType: "image/jpeg", base64: await shrinkPhoto(f) } }); setMsg(r.ok ? "Photo saved. It will also appear on your entry passes." : r.message); await q.refetch(); }
    catch { setMsg("The photo could not be saved. Please try again."); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function remove() {
    if (!window.confirm("Remove your account photo?")) return;
    setBusy(true); try { await del(); await q.refetch(); setMsg("Photo removed."); } finally { setBusy(false); }
  }

  return <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
    <div className="flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted ring-2 ring-primary/40">
      {q.isLoading || busy ? <LoaderCircle className="size-6 animate-spin text-muted-foreground" /> : url ? <img src={url} alt="Your photo" className="h-full w-full object-cover" /> : <UserRound className="size-10 text-muted-foreground" />}
    </div>
    <div className="text-center sm:text-left">
      <p className="text-sm font-semibold">My photo</p>
      <p className="text-xs text-muted-foreground">Used on your entry passes for events.</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}><Camera />{url ? "Change photo" : "Add photo"}</Button>
        {url && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove()}><Trash2 />Remove</Button>}
      </div>
      {msg && <p className="mt-1 text-xs text-muted-foreground">{msg}</p>}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
    </div>
  </div>;
}
