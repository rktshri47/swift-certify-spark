import { useEffect, useState } from "react";
import { Download, Share, X } from "@/components/icons";
import { Button } from "@/components/ui/button";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallApp() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    setInstalled(standalone);
    setHidden(localStorage.getItem("cergema-install-hide") === "1");
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BIPEvent); };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (installed || hidden || (!deferred && !ios)) return null;

  const install = async () => {
    if (deferred) { await deferred.prompt(); await deferred.userChoice; setDeferred(null); }
    else setShowIosHelp((v) => !v);
  };
  const dismiss = () => { localStorage.setItem("cergema-install-hide", "1"); setHidden(true); };

  return (
    <div className="fixed inset-x-3 bottom-20 z-50 rounded-2xl border bg-card p-3 shadow-xl md:hidden">
      <div className="flex items-center gap-3">
        <img src="/pwa-192.png" alt="" className="size-10 rounded-md" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Install CerGeMA app</p>
          <p className="text-xs text-muted-foreground">Open in one tap from your home screen.</p>
        </div>
        <Button size="sm" onClick={install}><Download />Install</Button>
        <button aria-label="Close" onClick={dismiss} className="text-muted-foreground"><X className="size-4" /></button>
      </div>
      {showIosHelp && <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">Tap <Share className="size-3.5" /> Share at the bottom of Safari, then choose “Add to Home Screen”.</p>}
    </div>
  );
}
