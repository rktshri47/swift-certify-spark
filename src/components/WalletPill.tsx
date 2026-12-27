import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Wallet } from "@phosphor-icons/react";
import { LiveIcon } from "@/components/LiveIcon";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { getMyAccount } from "@/lib/certificate.functions";
import { getWallet } from "@/lib/wallet.functions";

const WALLET_ROLES = ["platform_admin", "org_admin", "event_manager"];
const pill = "live inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ember";

/** Credits left in the wallet, always in the top bar. `roles` is undefined until they are known. */
export function WalletPill({ roles, className = "" }: { roles: readonly string[] | undefined; className?: string }) {
  const load = useServerFn(getWallet);
  const [activeOrg] = useActiveOrgId();
  const hasWallet = Boolean(roles?.some((r) => WALLET_ROLES.includes(r)));
  // The Wallet page reads the same entry, so a recharge shows here at once.
  const q = useQuery({ queryKey: ["wallet"], queryFn: () => load(), enabled: hasWallet, retry: false, refetchInterval: (s) => (s.state.data && !s.state.data.platformAdmin ? 60_000 : false) });
  if (!roles || (hasWallet && q.isLoading)) return <span aria-hidden className={`${pill} w-20 animate-pulse motion-reduce:animate-none ${className}`}/>;
  if (!hasWallet) return <Link to="/pricing" title="Wallet credits" aria-label="Wallet: 0 credits" className={`${pill} ${className}`}><LiveIcon icon={Wallet} className="size-5 text-ember"/><span className="tabular-nums">0</span><span className="hidden font-normal opacity-70 sm:inline">credits</span></Link>;
  const wholePlatform = Boolean(q.data?.platformAdmin) && (!activeOrg || activeOrg === PLATFORM_SCOPE);
  const org = wholePlatform ? undefined : q.data?.orgs.find((o) => o.id === activeOrg) ?? q.data?.orgs[0];
  const n = org ? Number(org.wallet_balance_credits ?? 0).toLocaleString("en-IN") : null;
  return <Link to="/admin/wallet" title={org ? `${org.name}: ${n} credits left` : "Wallet"} aria-label={n ? `Wallet: ${n} credits left` : "Wallet"} className={`${pill} ${className}`}>
    <LiveIcon icon={Wallet} className="size-5 text-ember"/>{n ? <><span className="tabular-nums">{n}</span><span className="hidden font-normal opacity-70 sm:inline">credits</span></> : <span>{wholePlatform ? "Wallets" : "Wallet"}</span>}
  </Link>;
}

/** The same pill for the public pages, where the roles are not known yet. */
export function MyWalletPill({ className }: { className?: string }) {
  const load = useServerFn(getMyAccount);
  const q = useQuery({ queryKey: ["my-account"], queryFn: () => load(), retry: false });
  if (q.isError) return null;
  return <WalletPill roles={q.data?.roles.map((r) => r.role)} {...(className ? { className } : {})}/>;
}
