import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { UserCircle } from "@phosphor-icons/react";
import { getMyPhoto } from "@/lib/profile-photo.functions";

const saved = () => { try { return localStorage.getItem("cergema-my-photo"); } catch { return null; } };

/** The account photo, shown only. AccountPhoto on My account is where it is changed. */
export function AccountAvatar({ className = "size-9" }: { className?: string }) {
  const load = useServerFn(getMyPhoto);
  const q = useQuery({ queryKey: ["my-photo"], queryFn: () => load(), staleTime: 30 * 60 * 1000 });
  const [cached] = useState(saved); const [broken, setBroken] = useState<string | null>(null);
  const url = q.data ? q.data.url : cached;
  return <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-frame-foreground/12 ${className}`}>{url && url !== broken ? <img src={url} alt="" decoding="async" className="size-full object-cover" onError={() => setBroken(url)}/> : <UserCircle weight="duotone" className="size-[72%]"/>}</span>;
}
