import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, LoaderCircle, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getMyPhoto, removeMyPhoto, setMyPhoto } from "@/lib/profile-photo.functions";
import { shrinkPhoto } from "@/lib/photo-shrink";

const CACHE_KEY = "cergema-my-photo";

export function AccountPhoto() {
  const get = useServerFn(getMyPhoto); const set = useServerFn(setMyPhoto); const del = useServerFn(removeMyPhoto);
  const q = useQuery({ queryKey: ["my-photo"], queryFn: () => get(), staleTime: 30 * 60 * 1000 });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  // Show the last known photo instantly while the fresh link loads.
  const [cached, setCached] = useState<string | null>(null);
  useEffect(() => { try { setCached(localStorage.getItem(CACHE_KEY)); } catch { /* ignore */ } }, []);
  useEffect(() => {
    if (!q.data) return;
    try { if (q.data.url) localStorage.setItem(CACHE_KEY, q.data.url); else localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
  }, [q.data]);
  const url = q.data ? q.data.url : cached;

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
      {busy || (q.isLoading && !cached) ? <LoaderCircle className="size-6 animate-spin text-muted-foreground" /> : url ? <img src={url} alt="Your photo" decoding="async" className="h-full w-full object-cover" onError={() => { try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ } setCached(null); }} /> : <UserRound className="size-10 text-muted-foreground" />}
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
