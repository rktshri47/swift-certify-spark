/** Browser-only decoded image cache, bounded to avoid retaining large event assets forever. */
const images = new Map<string, Promise<HTMLImageElement>>();
const MAX_IMAGES = 24;

export function loadCertificateImage(src: string): Promise<HTMLImageElement> {
  const cached = images.get(src);
  if (cached) {
    images.delete(src);
    images.set(src, cached);
    return cached;
  }
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  const pending = image.decode().then(() => image).catch((error: unknown) => {
    if (images.get(src) === pending) images.delete(src);
    throw error;
  });
  images.set(src, pending);
  while (images.size > MAX_IMAGES) {
    const oldest = images.keys().next().value;
    if (oldest === undefined) break;
    images.delete(oldest);
  }
  return pending;
}