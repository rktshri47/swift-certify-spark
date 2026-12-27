import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, RefreshCw } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { getPlatformAiStatus } from "@/lib/platform-admin.functions";

/** Mounted only in the platform view; its server function also checks platform authorization. */
export function PlatformAiStatus() {
  const load = useServerFn(getPlatformAiStatus);
  const q = useQuery({ queryKey: ["platform-ai-status"], queryFn: () => load(), refetchInterval: 60_000 });
  const issues = (q.data?.observations ?? []).filter((r) => r.state !== "available");
  const funding = issues.some((r) => r.state === "credits_required");
  const access = issues.some((r) => r.state === "configuration");
  return <section className="mt-6 border-y py-4" aria-label="Platform AI status">
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-semibold">{issues.length > 0 && <AlertTriangle className="size-4 text-destructive" />}Platform AI</h2>
      <Button variant="ghost" size="icon" aria-label="Refresh AI status" title="Refresh AI status" disabled={q.isFetching} onClick={() => void q.refetch()}><RefreshCw className={`size-4 ${q.isFetching ? "animate-spin" : ""}`} /></Button>
    </div>
    <p role="status" className={`mt-2 text-sm ${issues.length ? "text-destructive" : "text-muted-foreground"}`}>
      {q.isError ? "Service status could not be loaded." : q.isLoading ? "Loading service status…" : funding ? "Platform AI credits need attention. Recharge the platform AI account; organizer balances are separate." : access ? "Platform AI access needs attention. Check the platform AI account configuration." : issues.length ? "An AI interruption was reported. Review the latest affected tools below." : q.data?.observations.length ? "No unresolved interruption in the latest recorded requests." : "No AI requests recorded yet. Service availability is not yet confirmed."}
    </p>
    <p className="mt-2 text-xs text-muted-foreground">Master balance: not available automatically. Organization wallet credits are allocations, not the platform AI balance.</p>
    {issues.length > 0 && <details className="mt-3 text-xs"><summary className="cursor-pointer font-medium">Latest interruptions ({issues.length})</summary><ul className="mt-2 space-y-2">{issues.map((r) => <li key={r.feature} className="flex flex-wrap justify-between gap-x-3 gap-y-1"><span>{r.feature} · {r.state === "credits_required" ? "Platform recharge required" : r.state === "configuration" ? "Platform access required" : r.state === "busy" ? "Service busy" : "Service unavailable"}</span><time className="text-muted-foreground" dateTime={r.at}>{new Date(r.at).toLocaleString("en-IN")}</time></li>)}</ul></details>}
  </section>;
}