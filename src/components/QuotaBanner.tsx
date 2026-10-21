import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { UpgradeDialog } from "@/components/OrgDialogs";
import type { QuotaState } from "@/lib/quota";

type Q = { tier: string; quota: number; used: number; walletCredits: number; state: QuotaState };

/** Shows monthly free-certificate use and an upgrade prompt when the limit set in SuperAdmin settings is near or reached. */
export function QuotaBanner({ org, q, canManage }: { org: { id: string; name: string }; q: Q; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  const pct = q.quota > 0 ? Math.min(100, Math.round((q.used / q.quota) * 100)) : 100;
  const canUpgrade = canManage && q.tier !== "institutional_pro" && q.tier !== "enterprise";
  const msg = q.state === "blocked" ? "This month's free certificates are used up and the wallet has no credits. New certificates are paused until you upgrade or add credits."
    : q.state === "using_credits" ? `This month's free certificates are used up. Each new certificate now uses 1 credit (${q.walletCredits.toLocaleString("en-IN")} left).`
    : q.state === "near" ? "You have almost used this month's free certificates." : null;
  return <div className={`rounded-md border p-4 ${q.state === "blocked" ? "border-destructive/50 bg-destructive/10" : msg ? "border-primary/40 bg-primary/5" : "bg-card"}`}>
    <div className="flex justify-between text-sm"><span className="font-medium">Free certificates this month</span><span className="font-semibold tabular-nums">{q.used.toLocaleString("en-IN")} / {q.quota.toLocaleString("en-IN")}</span></div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full ${q.state === "blocked" ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} /></div>
    {msg && <><p className="mt-3 flex gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{msg}</p>
      {canManage && <div className="mt-3 flex flex-wrap gap-2">{canUpgrade && <Button size="sm" onClick={() => setOpen(true)}>Upgrade plan</Button>}<Button size="sm" variant="outline" asChild><Link to="/admin/wallet">Add credits</Link></Button></div>}</>}
    {open && <UpgradeDialog org={{ ...org, tier: q.tier }} onClose={() => setOpen(false)} />}
  </div>;
}
