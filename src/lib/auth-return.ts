/** What Google (or an email link) left in the address when it sent the visitor back to the sign-in page. */
export type AuthReturn = { kind: "none" } | { kind: "signing-in" } | { kind: "failed"; message: string };

export function readAuthReturn(hash: string, search: string): AuthReturn {
  const h = new URLSearchParams(hash.replace(/^#/, ""));
  const s = new URLSearchParams(search);
  const get = (k: string) => h.get(k) ?? s.get(k);
  const error = get("error_code") ?? get("error");
  if (error) return { kind: "failed", message: friendlyAuthError(error, get("error_description") ?? "") };
  return h.has("access_token") || s.has("code") || s.has("token_hash") ? { kind: "signing-in" } : { kind: "none" };
}

/** The address without what the sign-in left in it; anything else (such as a campaign tag) stays. */
export function withoutAuthReturn(pathname: string, search: string): string {
  const s = new URLSearchParams(search);
  for (const k of ["code", "token_hash", "type", "error", "error_code", "error_description", "state"]) s.delete(k);
  const rest = s.toString();
  return rest ? `${pathname}?${rest}` : pathname;
}

export function friendlyAuthError(code: string, detail: string) {
  if (/access_denied/i.test(code) && !/expired/i.test(detail)) return "Sign-in was cancelled. Please try again, or use your email below.";
  if (/expired/i.test(`${code} ${detail}`)) return "This link has expired. Please sign in again.";
  return "Sign-in could not be completed. Please try again, or use your email below.";
}
