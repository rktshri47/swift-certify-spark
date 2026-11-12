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

export async function resolveTemplate(admin: any, t: CertificateTemplate): Promise<CertificateTemplate> {
  const logos = t.layout.logos ?? [];
  const roles = Object.entries(t.layout.roleDesigns ?? {});
  const map = await signRefs(admin, [t.backgroundUrl, ...t.layout.signatures.map((s) => s.imageUrl), ...logos.map((l) => l.imageUrl), ...roles.map(([, d]) => d.backgroundUrl)]);
  const r = (v: string | null) => (v && v.startsWith(ASSET_PREFIX) ? map[v] ?? null : v);
  const roleDesigns = Object.fromEntries(roles.map(([k, d]) => [k, { ...d, backgroundUrl: r(d.backgroundUrl) }]));
  return { ...t, backgroundUrl: r(t.backgroundUrl), layout: { ...t.layout, roleDesigns, signatures: t.layout.signatures.map((s) => ({ ...s, imageUrl: r(s.imageUrl) })), logos: logos.map((l) => ({ ...l, imageUrl: r(l.imageUrl) ?? "" })).filter((l) => l.imageUrl) } };
}
