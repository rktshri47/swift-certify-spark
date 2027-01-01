import { checkPageUrl, imageKind } from "./event-intake";

export type PictureType = "image/png" | "image/jpeg" | "image/webp";
export type LinkedPicture = { ok: true; bytes: Uint8Array; type: PictureType } | { ok: false; message: string };

const MB = 1024 * 1024;

/** Reads the answer but stops as soon as it passes the limit, because a server may leave out or misstate its size. */
async function readUpTo(res: Response, max: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get("content-length") ?? 0) > max) { await res.body?.cancel(); return null; }
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader(); const parts: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(size); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Brings one picture from a public link. Every redirect is re-checked, and only a real PNG / JPG / WebP is accepted; otherwise the message says why in the organizer's words. */
export async function fetchLinkedPicture(link: string, maxBytes: number, timeoutMs = 8000): Promise<LinkedPicture> {
  const closed = { ok: false as const, message: "This link could not be opened. It may be private or removed. Please check it, or upload the picture instead." };
  let next = link;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const checked = checkPageUrl(next);
      if (!checked.ok) return hop === 0 ? { ok: false, message: "Please paste the full link of a picture, like https://college.edu/photo.jpg" } : closed;
      const res = await fetch(checked.url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": "Mozilla/5.0 (compatible; Utsara event reader)", Accept: "image/webp,image/png,image/jpeg,*/*;q=0.5" } });
      if (res.status >= 300 && res.status < 400) {
        const to = res.headers.get("location"); await res.body?.cancel();
        if (!to) return closed;
        next = new URL(to, checked.url).toString(); continue;
      }
      if (!res.ok) { await res.body?.cancel(); return closed; }
      if ((res.headers.get("content-type") ?? "").toLowerCase().includes("html")) {
        await res.body?.cancel();
        return { ok: false, message: "This link opens a web page, not a picture. Open the picture, copy its image address and paste that, or upload the picture instead." };
      }
      const bytes = await readUpTo(res, maxBytes);
      if (!bytes) return { ok: false, message: `This picture is over ${Math.round(maxBytes / MB)} MB. Please use a smaller one.` };
      const type = imageKind(bytes);
      return type ? { ok: true, bytes, type } : { ok: false, message: "This link is not a JPG, PNG or WebP picture. Please use another link, or upload the picture." };
    }
  } catch { /* unreachable or too slow */ }
  return closed;
}
