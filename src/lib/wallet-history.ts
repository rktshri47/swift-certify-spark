/** What a wallet entry did: credits came in, credits were spent, or money bought a plan or pass (no credits moved). */
export type WalletKind = "added" | "used" | "plans";
export const WALLET_KINDS: readonly WalletKind[] = ["added", "used", "plans"];
export const WALLET_KIND_LABEL: Record<WalletKind, string> = { added: "Added", used: "Used", plans: "Plans" };

export function walletKind(credits: number): WalletKind {
  return credits > 0 ? "added" : credits < 0 ? "used" : "plans";
}

/** The amount shown on the right of an entry. A plan shows the money paid, never "0 credits". */
export function walletAmount(credits: number, amountMinor: number | null): string {
  const kind = walletKind(credits);
  if (kind === "plans") return amountMinor ? `₹${(amountMinor / 100).toLocaleString("en-IN")}` : "—";
  return `${kind === "added" ? "+" : "−"}${Math.abs(credits).toLocaleString("en-IN")} credits`;
}
