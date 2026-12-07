/** Organizer-visible recovery never reveals the platform's billing or configuration. */
export const AI_UNAVAILABLE = "AI is temporarily unavailable. Please try later or use the available non-AI options. No credits were deducted from your wallet.";

export type AiServiceState = "available" | "credits_required" | "configuration" | "busy" | "unavailable";

export function aiServiceState(status: number | undefined, code?: string): AiServiceState {
  if (status === 402 || code === "payment_required") return "credits_required";
  if (status === 401 || status === 403 || code === "configuration_error" || code === "authentication_error" || code === "permission_denied") return "configuration";
  if (status === 429 || code === "rate_limited") return "busy";
  return "unavailable";
}