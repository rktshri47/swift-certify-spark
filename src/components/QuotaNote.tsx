import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BadgeCheck, Sparkles } from "@/components/icons";
import { getEventReport } from "@/lib/staff-data.functions";
import { freeLeft, issuableNow } from "@/lib/quota";

/** Quiet, read-only line: how many certificates can be issued now and the wallet credits. Only a short "Add credits" link appears, and only when the wallet cannot cover the selection. */
export function QuotaNote({ eventId, willUse, aiOnly }: { eventId: string; willUse?: number; aiOnly?: boolean }) {
  const q = useQuery({ queryKey: ["event-report", eventId], queryFn: () => getEventReport({ data: { eventId } }) });
  const u = q.data?.quota; if (!u) return null;
  // While designing, nothing is issued, so only the AI credits matter.
  if (aiOnly) return <p className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Sparkles className="size-3.5 text-primary" /><strong className="text-foreground">{u.walletCredits.toLocaleString("en-IN")}</strong> AI credits left</p>;
  const left = freeLeft(u.quota, u.used); const cost = (u as { certCost?: number }).certCost ?? 1; const total = issuableNow(u.quota, u.used, u.walletCredits, cost);
  const short = willUse !== undefined && willUse > total;
  return <p className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border px-3 py-2 text-xs ${short ? "border-destructive/50 bg-destructive/10" : "bg-muted/40 text-muted-foreground"}`}>
    <span className="inline-flex items-center gap-1"><BadgeCheck className="size-3.5 text-primary" /><strong className="text-foreground">{left.toLocaleString("en-IN")}</strong> {u.perEvent ? "certificates left for this event" : "free certificates left this month"}</span>
    <span className="inline-flex items-center gap-1"><Sparkles className="size-3.5 text-primary" /><strong className="text-foreground">{u.walletCredits.toLocaleString("en-IN")}</strong> credits (for AI{cost === 0 ? " · extra certificates free" : ` · ${cost} per extra certificate`})</span>
    {willUse !== undefined && willUse > 0 && <span className="text-foreground">{short ? <>Not enough for {willUse}. <Link to="/admin/wallet" className="font-medium text-primary underline">Add credits</Link></> : `${willUse} will be issued · enough available`}</span>}
  </p>;
}
