import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { getWalletHistory, getWalletTotals } from "@/lib/wallet.functions";
import { WALLET_KIND_LABEL, WALLET_KINDS, walletAmount, walletKind, type WalletKind } from "@/lib/wallet-history";

const BADGE: Record<WalletKind, string> = { added: "bg-success/15 text-success", used: "bg-chart-4/20 text-foreground", plans: "bg-primary/10 text-primary" };

/** All credits ever added and used, from every entry and not only the ones listed. */
export function WalletTotals({ orgId }: { orgId: string }) {
  const load = useServerFn(getWalletTotals);
  const q = useQuery({ queryKey: ["wallet", "totals", orgId], queryFn: () => load({ data: { organizationId: orgId } }), enabled: Boolean(orgId) });
  const show = (n: number | undefined, sign: string) => (n === undefined ? "—" : `${n > 0 ? sign : ""}${n.toLocaleString("en-IN")}`);
  return <div className="mt-5 border-t pt-4">
    <dl className="grid grid-cols-2 gap-4">
      <div><dt className="text-xs text-muted-foreground">Added so far</dt><dd className="text-xl font-semibold tabular-nums text-success">{show(q.data?.added, "+")}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Used so far</dt><dd className="text-xl font-semibold tabular-nums">{show(q.data?.used, "−")}</dd></div>
    </dl>
    {q.isError && <p className="mt-2 text-xs text-destructive">Totals could not be loaded.</p>}
  </div>;
}

export function WalletHistory({ orgId, kind, onKind }: { orgId: string; kind: WalletKind | undefined; onKind: (kind: WalletKind | undefined) => void }) {
  const load = useServerFn(getWalletHistory);
  const q = useInfiniteQuery({
    queryKey: ["wallet", "history", orgId, kind ?? "all"], initialPageParam: 0, enabled: Boolean(orgId),
    queryFn: ({ pageParam }) => load({ data: { organizationId: orgId, offset: pageParam, ...(kind ? { kind } : {}) } }),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
  });
  const rows = q.data?.pages.flatMap((page) => page.rows) ?? [];
  return <section className="mt-10" aria-label="History">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">History</h2>
      <div role="group" aria-label="Show" className="flex gap-1.5">{[undefined, ...WALLET_KINDS].map((k) =>
        <Button key={k ?? "all"} size="sm" variant={k === kind ? "default" : "outline"} aria-pressed={k === kind} onClick={() => onKind(k)}>{k ? WALLET_KIND_LABEL[k] : "All"}</Button>)}</div>
    </div>
    <div className="mt-3 divide-y rounded-2xl border bg-card">
      {q.isPending ? <p className="p-3 text-sm text-muted-foreground">Loading history…</p>
        : q.isError ? <p className="flex items-center gap-3 p-3 text-sm text-destructive">History could not be loaded. <Button size="sm" variant="outline" onClick={() => void q.refetch()}>Retry</Button></p>
        : rows.length === 0 ? <p className="p-3 text-sm text-muted-foreground">{kind ? "Nothing here yet." : "No transactions yet."}</p>
        : rows.map((h) => { const k = walletKind(h.credits); return <div key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-3 text-sm">
          <div className="min-w-0"><p className="break-words">{h.description ?? h.transaction_type}</p><p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString("en-IN")}</p>
            {h.invoice_number && <Link to="/admin/invoice/$transactionId" params={{ transactionId: h.id }} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline"><FileText className="size-3.5" />Tax invoice {h.invoice_number}</Link>}</div>
          <div className="text-right"><p className={`whitespace-nowrap font-semibold tabular-nums ${k === "added" ? "text-success" : ""}`}>{walletAmount(h.credits, h.amount_minor)}</p>
            <span className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-medium ${BADGE[k]}`}>{k === "plans" ? "Plan" : WALLET_KIND_LABEL[k]}</span></div>
        </div>; })}
    </div>
    {q.hasNextPage && <Button className="mt-3" size="sm" variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Load more</Button>}
  </section>;
}
