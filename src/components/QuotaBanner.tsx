import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { freeLeft, type QuotaState } from "@/lib/quota";

type Q = { tier: string; quota: number; used: number; walletCredits: number; certCost?: number; perEvent?: boolean; state: QuotaState };

/** Shows certificate allowance use (whole event for pay-per-event, monthly otherwise) and an upgrade prompt when the limit set in SuperAdmin settings is near or reached. */
export function QuotaBanner({ org, q, canManage }: { org: { id: string; name: string }; q: Q; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  const pct = q.quota > 0 ? Math.min(100, Math.round((q.used / q.quota) * 100)) : 100;
  const canUpgrade = canManage && q.tier !== "institutional_pro" && q.tier !== "enterprise";
  const cost = q.certCost ?? 1;
  const costText = cost === 0 ? "extra certificates are free" : `${cost} credit${cost === 1 ? "" : "s"} per certificate after the free ones`;
  const perEvent = q.perEvent ?? q.tier === "pay_per_event";
  const left = freeLeft(q.quota, q.used);
  const lowEvent = perEvent && (q.state === "ok" || q.state === "near") && q.quota > 0 && left <= 10;
  const msg = perEvent && q.state === "blocked" ? "Event certificates are used up and your wallet has no credits. New certificates are paused until you add credits or upgrade your plan."
    : perEvent && q.state === "using_credits" ? `All ${q.quota.toLocaleString("en-IN")} event certificates are used. ${cost === 0 ? "New certificates are still issued at no cost." : `Each new certificate now uses ${cost} credit${cost === 1 ? "" : "s"} from your wallet (${q.walletCredits.toLocaleString("en-IN")} left).`}`
    : lowEvent ? `Your certificates are being used fast — only ${left.toLocaleString("en-IN")} left. After this, certificates can be issued from your wallet credits, or you can upgrade your plan.`
    : q.state === "blocked" ? "This month's free certificates are used up and the wallet has no credits. New certificates are paused until you upgrade or add credits."
    : q.state === "using_credits" ? `This month's free certificates are used up. ${cost === 0 ? "New certificates are still issued at no cost." : `Each new certificate now uses ${cost} credit${cost === 1 ? "" : "s"} (${q.walletCredits.toLocaleString("en-IN")} left).`}`
      : !perEvent && q.state === "near" ? "You have almost used this month's free certificates." : null;
  return <div className={`rounded-md border p-4 ${q.state === "blocked" ? "border-destructive/50 bg-destructive/10" : msg ? "border-primary/40 bg-primary/5" : "bg-card"}`}>
    <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-sm font-semibold">Usage & balance</h2>
      {canManage && <div className="flex flex-wrap gap-2">{canUpgrade && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Upgrade plan</Button>}<Button size="sm" asChild><Link to="/admin/wallet">Add credits</Link></Button></div>}</div>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <div><p className="text-2xl font-semibold tabular-nums">{left.toLocaleString("en-IN")} <span className="text-sm font-normal text-muted-foreground">{perEvent ? "certificates left" : "free certificates left"}</span></p><p className="text-xs text-muted-foreground">{q.used.toLocaleString("en-IN")} of {q.quota.toLocaleString("en-IN")} {perEvent ? "used for this event" : "used this month · refills on the 1st"}</p></div>
      <div><p className="text-2xl font-semibold tabular-nums">{q.walletCredits.toLocaleString("en-IN")} <span className="text-sm font-normal text-muted-foreground">credits</span></p><p className="text-xs text-muted-foreground">Used for AI help · {costText}</p></div>
    </div>
    <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full ${q.state === "blocked" ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} /></div>
    {msg && <><p className="mt-3 flex gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{msg}</p>
</>}
    {open && <UpgradeDialog org={{ ...org, tier: q.tier }} onClose={() => setOpen(false)} />}
  </div>;
}
