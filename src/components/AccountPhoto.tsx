import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, LoaderCircle, Trash2, UserRound } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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

  return <div className="relative size-16 shrink-0 sm:size-18">
    <Button type="button" variant="ghost" disabled={busy} aria-label={url ? "Change photo" : "Add photo"} title={url ? "Change photo" : "Add photo"} onClick={() => input.current?.click()} className="size-full overflow-hidden rounded-full bg-muted p-0 ring-1 ring-border">
      {busy || (q.isLoading && !cached) ? <LoaderCircle className="size-5 animate-spin text-muted-foreground" /> : url ? <img src={url} alt="Your photo" decoding="async" className="size-full object-cover" onError={() => { try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ } setCached(null); }} /> : <UserRound className="size-7 text-muted-foreground" />}
    </Button>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" variant="secondary" size="icon" disabled={busy} aria-label="Photo options" title="Photo options" className="absolute -bottom-1 -right-1 size-8 rounded-full border border-background shadow-sm"><Camera className="size-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => input.current?.click()}><Camera />{url ? "Change photo" : "Add photo"}</DropdownMenuItem>
        {url && <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void remove()}><Trash2 />Remove</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <p role="status" className="sr-only">{msg}</p>
    {msg && !msg.startsWith("Photo saved") && msg !== "Photo removed." && <p role="alert" className="absolute top-full z-10 mt-2 w-56 rounded-md border bg-popover p-2 text-xs text-popover-foreground shadow-sm">{msg}</p>}
    <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
  </div>;
}
