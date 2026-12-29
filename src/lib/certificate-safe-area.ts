import { presetFromRef } from "./certificate-template";

/** The part of the page inside the frame, as fractions of its width and height. */
export type SafeArea = { left: number; top: number; right: number; bottom: number };
type Orientation = "landscape" | "portrait";
type Qr = { x: number; y: number; size: number };

/** The page on the 150 DPI grid that designs are drawn on. */
const PAGE = { landscape: { w: 1754, h: 1240 }, portrait: { w: 1240, h: 1754 } };
/** Space kept free under the QR for the ID line, and the "Powered by" line above it on a narrow page. */
export const FOOTER_HEIGHT = 40;

/** How far in from the edge each ready design's last line or ornament ends, with a little air. Follows certificate-presets.ts. */
const INSET = {
  double: { x: 98, top: 98, bottom: 98 }, crest: { x: 98, top: 98, bottom: 98 }, silver: { x: 98, top: 98, bottom: 98 },
  heritage: { x: 84, top: 84, bottom: 84 }, band: { x: 134, top: 60, bottom: 60 }, minimal: { x: 90, top: 40, bottom: 104 },
};
/** Uploaded and AI pictures: nobody can know where their border is, so assume it takes up the outer 8%. */
const PICTURE_INSET = { x: 99, top: 99, bottom: 99 };

export function safeArea(backgroundRef: string | null | undefined, orientation: Orientation): SafeArea {
  const { w, h } = PAGE[orientation], style = presetFromRef(backgroundRef)?.style;
  const m = style ? INSET[style] : PICTURE_INSET;
  return { left: m.x / w, top: m.top / h, right: 1 - m.x / w, bottom: 1 - m.bottom / h };
}

/** The nearest place where the whole QR, with its white margin, is inside the frame and clear of an ID line printed inside it. */
export function qrInside<Q extends Qr>(qr: Q, backgroundRef: string | null | undefined, orientation: Orientation, footerInside: boolean): Q {
  const { w, h } = PAGE[orientation], area = safeArea(backgroundRef, orientation);
  const bottom = area.bottom - (footerInside ? FOOTER_HEIGHT / h : 0), hw = qr.size / 2, hh = (qr.size * w) / h / 2;
  const clamp = (v: number, min: number, max: number) => Number(Math.min(max, Math.max(min, v)).toFixed(4));
  return { ...qr, x: clamp(qr.x, area.left + hw, area.right - hw), y: clamp(qr.y, area.top + hh, bottom - hh) };
}

/** Where the QR goes on a new design: bottom right, beside the signatures on a wide page and below them on a tall one. */
export const defaultQr = <Q extends Qr>(qr: Q, backgroundRef: string | null | undefined, orientation: Orientation): Q =>
  qrInside({ ...qr, x: 0.87, y: orientation === "portrait" ? 1 : 0.8 }, backgroundRef, orientation, true);

export function isQrInside(qr: Qr, backgroundRef: string | null | undefined, orientation: Orientation, footerInside: boolean): boolean {
  const best = qrInside(qr, backgroundRef, orientation, footerInside);
  return Math.abs(best.x - qr.x) < 0.001 && Math.abs(best.y - qr.y) < 0.001;
}
