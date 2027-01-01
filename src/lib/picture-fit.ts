import { z } from "zod";

/** How a picture sits in a page or banner: which part stays in view (0 = left/top, 1 = right/bottom) and how far it is zoomed in. */
export const pictureFitSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), zoom: z.number().min(1).max(3) });
export type PictureFit = z.infer<typeof pictureFitSchema>;
export const CENTRED: PictureFit = { x: 0.5, y: 0.5, zoom: 1 };

/** Where to draw a picture so it fills the page by cropping; its width and height always grow by the same amount. */
export function coverRect(pic: { width: number; height: number }, page: { width: number; height: number }, fit: PictureFit = CENTRED) {
  const scale = Math.max(page.width / pic.width, page.height / pic.height) * fit.zoom;
  const width = pic.width * scale, height = pic.height * scale;
  return { x: (page.width - width) * fit.x, y: (page.height - height) * fit.y, width, height };
}

/** The same thing for a picture on a web page that already uses object-cover. */
export function coverStyle(value: unknown): { objectPosition: string; transform: string; transformOrigin: string } | undefined {
  const fit = pictureFitSchema.safeParse(value);
  if (!fit.success) return undefined;
  const at = `${fit.data.x * 100}% ${fit.data.y * 100}%`;
  return { objectPosition: at, transform: `scale(${fit.data.zoom})`, transformOrigin: at };
}

/** Why a picture may look blurry: it is too small itself, or a big enough one is zoomed in too far. Null when it is fine. */
export function pictureWarning(pic: { width: number; height: number }, ratio: number, need: number, fit: PictureFit = CENTRED): "small" | "zoomed" | null {
  if (!pictureTooSmall(pic, ratio, need, fit)) return null;
  return pictureTooSmall(pic, ratio, need, { ...fit, zoom: 1 }) ? "small" : "zoomed";
}

/** True when the part of the picture in view has fewer pixels than the place needs to look sharp. `need` is the wanted width. */
export function pictureTooSmall(pic: { width: number; height: number }, ratio: number, need: number, fit: PictureFit = CENTRED): boolean {
  if (!pic.width || !pic.height) return false;
  return Math.min(pic.width, pic.height * ratio) / fit.zoom < need;
}
