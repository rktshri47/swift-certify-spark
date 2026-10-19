import { useEffect, useState } from "react";

/** Sentinel scope chosen in the switcher by platform admins: all organizations. */
export const PLATFORM_SCOPE = "platform-all-orgs";

const KEY = "cergema-active-org";
const EVT = "cergema-active-org-change";

export function setActiveOrgId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(KEY, id); else window.localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVT));
}

/** The organization chosen in the staff header; shared by Overview, Wallet and the switcher. */
export function useActiveOrgId(): [string | null, (id: string | null) => void] {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setId(window.localStorage.getItem(KEY));
    read();
    window.addEventListener(EVT, read); window.addEventListener("storage", read);
    return () => { window.removeEventListener(EVT, read); window.removeEventListener("storage", read); };
  }, []);
  return [id, setActiveOrgId];
}
