import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLinkedPicture } from "./picture-link.server";

const MAX = 5 * 1024 * 1024;
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2, 3, 4]);
const answer = (...replies: Response[]) => { const f = vi.fn(async () => replies.shift() ?? new Response(null, { status: 500 })); vi.stubGlobal("fetch", f); return f; };
const problem = async (link: string) => { const r = await fetchLinkedPicture(link, MAX); return r.ok ? "" : r.message; };

afterEach(() => vi.unstubAllGlobals());

describe("picture from a web link", () => {
  it("brings a real picture, also after a redirect", async () => {
    answer(new Response(null, { status: 302, headers: { location: "https://cdn.site.org/a.png" } }), new Response(png, { headers: { "content-type": "image/png" } }));
    const r = await fetchLinkedPicture("https://site.org/a", MAX);
    expect(r.ok && r.type).toBe("image/png");
    expect(r.ok && Array.from(r.bytes)).toEqual(Array.from(png));
  });
  it("says when the link is a web page, closed, or another kind of file", async () => {
    answer(new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8" } }));
    expect(await problem("https://www.stmarytx.edu/about/")).toContain("opens a web page");
    answer(new Response(null, { status: 404 }));
    expect(await problem("https://site.org/gone.jpg")).toContain("could not be opened");
    answer(new Response("GIF89a not a supported picture", { headers: { "content-type": "image/png" } }));
    expect(await problem("https://site.org/a.png")).toContain("not a JPG, PNG or WebP");
  });
  it("stops at the size limit even when the server does not state the size", async () => {
    answer(new Response(new Uint8Array(MAX + 1), { headers: { "content-type": "image/png" } }));
    expect(await problem("https://site.org/big.png")).toContain("over 5 MB");
  });
  it("never opens a private address, directly or through a redirect", async () => {
    const direct = answer();
    expect(await problem("http://192.168.1.4/a.png")).toContain("full link of a picture");
    expect(direct).not.toHaveBeenCalled();
    const hop = answer(new Response(null, { status: 302, headers: { location: "http://127.0.0.1/a.png" } }), new Response(png));
    expect(await problem("https://site.org/a.png")).toContain("could not be opened");
    expect(hop).toHaveBeenCalledTimes(1);
  });
  it("accepts logo bytes under 2 MB without retaining the source link", async () => {
    answer(new Response(png, { headers: { "content-type": "image/png" } }));
    const result = await fetchLinkedPicture("https://site.org/logo.png", 2 * 1024 * 1024);
    expect(result).toEqual({ ok: true, bytes: png, type: "image/png" });
  });
  it("rejects logos over 2 MB", async () => {
    answer(new Response(new Uint8Array(2 * 1024 * 1024 + 1)));
    const result = await fetchLinkedPicture("https://site.org/logo.png", 2 * 1024 * 1024);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("over 2 MB");
  });
});
