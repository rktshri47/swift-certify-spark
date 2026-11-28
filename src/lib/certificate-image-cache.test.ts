import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("decoded certificate assets", () => {
  it("shares in-flight and decoded images across repeat previews", async () => {
    const decode = vi.fn().mockResolvedValue(undefined);
    const ImageMock = vi.fn(function () { return { decode, src: "", crossOrigin: "" }; });
    vi.stubGlobal("Image", ImageMock);
    const { loadCertificateImage } = await import("./certificate-image-cache");
    const first = loadCertificateImage("logo");
    expect(loadCertificateImage("logo")).toBe(first);
    await first;
    expect(loadCertificateImage("logo")).toBe(first);
    expect(ImageMock).toHaveBeenCalledTimes(1);
  });

  it("retries failed images instead of caching the failure", async () => {
    const decode = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    vi.stubGlobal("Image", vi.fn(function () { return { decode, src: "", crossOrigin: "" }; }));
    const { loadCertificateImage } = await import("./certificate-image-cache");
    await expect(loadCertificateImage("signature")).rejects.toThrow("offline");
    await expect(loadCertificateImage("signature")).resolves.toBeDefined();
    expect(decode).toHaveBeenCalledTimes(2);
  });

  it("bounds the cache to 24 images and evicts the least recently used", async () => {
    const ImageMock = vi.fn(function () { return { decode: () => Promise.resolve(), src: "", crossOrigin: "" }; });
    vi.stubGlobal("Image", ImageMock);
    const { loadCertificateImage } = await import("./certificate-image-cache");
    for (let i = 0; i < 24; i++) await loadCertificateImage(`asset-${i}`);
    await loadCertificateImage("asset-0");
    await loadCertificateImage("asset-24");
    await loadCertificateImage("asset-0");
    expect(ImageMock).toHaveBeenCalledTimes(25);
    await loadCertificateImage("asset-1");
    expect(ImageMock).toHaveBeenCalledTimes(26);
  });
});