import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getRegistrationNameLanguage, suggestLocalName } from "@/lib/registration.functions";

/** Event's certificate name language + live auto-writing of the local-script name. */
export function useAutoLocalName(eventId: string, englishName: string, enabled = true) {
  const getLang = useServerFn(getRegistrationNameLanguage);
  const suggest = useServerFn(suggestLocalName);
  const [info, setInfo] = useState<{ mode: string; language: string; languageName: string } | null>(null);
  const [local, setLocal] = useState("");
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => { if (enabled) getLang({ data: { eventId } }).then(setInfo).catch(() => setInfo(null)); }, [eventId, enabled]);
  const needed = !!info && info.mode !== "english_only" && info.language !== "en";
  useEffect(() => {
    if (!needed || edited) return;
    const name = englishName.trim();
    if (name.length < 2) { setLocal(""); return; }
    const id = ++seq.current;
    const t = window.setTimeout(() => {
      setBusy(true);
      suggest({ data: { eventId, name } }).then((r) => { if (id === seq.current && r.name) setLocal(r.name); }).catch(() => {}).finally(() => { if (id === seq.current) setBusy(false); });
    }, 700);
    return () => window.clearTimeout(t);
  }, [englishName, needed, edited, eventId]);
  return {
    needed, languageName: info?.languageName ?? "", local, busy, edited,
    setLocal: (v: string) => { setLocal(v); setEdited(v.trim().length > 0); },
    reset: () => { setLocal(""); setEdited(false); },
  };
}
