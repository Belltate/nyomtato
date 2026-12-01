import type { FitMode, Rect } from './layout';
import { mmToPt } from './units';

export function placeContent(contentW: number, contentH: number, boxW: number, boxH: number, fit: FitMode): Rect {
  const sx = boxW / contentW;
  const sy = boxH / contentH;
  const scale = fit === 'fit' ? Math.min(sx, sy) : Math.max(sx, sy);
  const w = contentW * scale;
  const h = contentH * scale;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

export interface DrawBox {
  /** page position (mm) of the visual bounding box */
  left: number;
  top: number;
  /** content size (mm) before rotation */
  width: number;
  height: number;
  /** content is turned 90° clockwise; the visual box is height × width */
  rotate: boolean;
}

export function computeDrawBox(slot: Rect, contentW: number, contentH: number, fit: FitMode, rotate: boolean): DrawBox {
  if (!rotate) {
    const c = placeContent(contentW, contentH, slot.w, slot.h, fit);
    return { left: slot.x + c.x, top: slot.y + c.y, width: c.w, height: c.h, rotate: false };
  }
  // Lay the content out in the slot turned sideways (a frame of slot.h × slot.w),
  // then turn that frame 90° clockwise: frame point (u, v) → page (slot.x + slot.w - v, slot.y + u).
  const c = placeContent(contentW, contentH, slot.h, slot.w, fit);
  return { left: slot.x + slot.w - (c.y + c.h), top: slot.y + c.x, width: c.w, height: c.h, rotate: true };
}

export interface CssDraw {
  left: number;
  top: number;
  width: number;
  height: number;
  transform: string;
}

export function toCssDraw(box: DrawBox): CssDraw {
  if (!box.rotate) {
    return { left: box.left, top: box.top, width: box.width, height: box.height, transform: 'none' };
  }
  const visualW = box.height;
  const visualH = box.width;
  return {
    left: box.left + (visualW - box.width) / 2,
    top: box.top + (visualH - box.height) / 2,
    width: box.width,
    height: box.height,
    transform: 'rotate(90deg)',
  };
}

export interface PdfDraw {
  x: number;
  y: number;
  width: number;
  height: number;
  rotateDeg: number;
}

export function toPdfDraw(box: DrawBox, pageHeightMm: number): PdfDraw {
  const pageH = mmToPt(pageHeightMm);
  if (!box.rotate) {
    return {
      x: mmToPt(box.left),
      y: pageH - mmToPt(box.top + box.height),
      width: mmToPt(box.width),
      height: mmToPt(box.height),
      rotateDeg: 0,
    };
  }
  // pdf-lib rotates around (x, y). With -90° the image's top-left corner lands at the
  // visual top-right, and the drawn area spans x..x+height and y-width..y.
  return {
    x: mmToPt(box.left),
    y: pageH - mmToPt(box.top),
    width: mmToPt(box.width),
    height: mmToPt(box.height),
    rotateDeg: -90,
  };
}
