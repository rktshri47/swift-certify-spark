import { useSyncExternalStore } from "react";

/** Sentinel scope chosen in the switcher by platform admins: all organizations. */
export const PLATFORM_SCOPE = "platform-all-orgs";

const KEY = "cergema-active-org";
const EVT = "cergema-active-org-change";

export function setActiveOrgId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(KEY, id); else window.localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVT));
}

const read = () => window.localStorage.getItem(KEY);
function subscribe(onChange: () => void) {
  window.addEventListener(EVT, onChange); window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVT, onChange); window.removeEventListener("storage", onChange); };
}

/** The organization chosen in the staff header; shared by Overview, Wallet and the switcher.
 *  Known from the first render, so a page never loads once for "no organization" and again for the real one. */
export function useActiveOrgId(): [string | null, (id: string | null) => void] {
  return [useSyncExternalStore(subscribe, read, () => null), setActiveOrgId];
}
