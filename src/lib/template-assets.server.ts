import type { CertificateTemplate } from "./certificate-template";

export const ASSET_PREFIX = "asset:";

// Resolve private storage references into short-lived signed URLs for rendering.
export async function signRefs(admin: any, refs: (string | null | undefined)[]) {
  const map: Record<string, string> = {};
  const paths = [...new Set(refs.filter((r): r is string => !!r && r.startsWith(ASSET_PREFIX)))];
  await Promise.all(paths.map(async (ref) => {
    const { data } = await admin.storage.from("certificate-assets").createSignedUrl(ref.slice(ASSET_PREFIX.length), 3600);
    if (data?.signedUrl) map[ref] = data.signedUrl;
  }));
  return map;
}

/** Same as signRefs but in one request, for long lists such as speaker photos. */
export async function signRefsBatch(admin: any, refs: (string | null | undefined)[], seconds = 3600) {
  const map: Record<string, string> = {};
  const paths = [...new Set(refs.filter((r): r is string => !!r && r.startsWith(ASSET_PREFIX)))].map((r) => r.slice(ASSET_PREFIX.length));
  if (!paths.length) return map;
  const { data } = await admin.storage.from("certificate-assets").createSignedUrls(paths, seconds);
  for (const row of (data ?? []) as { path: string | null; signedUrl: string | null; error: string | null }[]) if (row.path && row.signedUrl && !row.error) map[`${ASSET_PREFIX}${row.path}`] = row.signedUrl;
  return map;
}

export async function resolveTemplate(admin: any, t: CertificateTemplate): Promise<CertificateTemplate> {
  const logos = t.layout.logos ?? [];
  const map = await signRefs(admin, [t.backgroundUrl, ...t.layout.signatures.map((s) => s.imageUrl), ...logos.map((l) => l.imageUrl)]);
  const r = (v: string | null) => (v && v.startsWith(ASSET_PREFIX) ? map[v] ?? null : v);
  return { ...t, backgroundUrl: r(t.backgroundUrl), layout: { ...t.layout, signatures: t.layout.signatures.map((s) => ({ ...s, imageUrl: r(s.imageUrl) })), logos: logos.map((l) => ({ ...l, imageUrl: r(l.imageUrl) ?? "" })).filter((l) => l.imageUrl) } };
}
