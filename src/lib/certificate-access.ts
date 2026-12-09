/** Issued credentials are independent of event publication; drafts are not credentials. */
export function hasIssuedCertificate(issuedAt: string | null, hash: string | null): boolean {
  return Boolean(issuedAt && hash);
}

/** Only call after matching the holder's verified email (or email-code session). */
export function holderCanSeeCertificate(published: boolean, issuedAt: string | null, hash: string | null): boolean {
  return published || hasIssuedCertificate(issuedAt, hash);
}