import type { PaperSize } from './units';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FitMode = 'fill' | 'fit';

export type LayoutId =
  | 'grid1'
  | 'grid2'
  | 'grid4'
  | 'grid6'
  | 'grid9'
  | 'size10x15'
  | 'size13x18'
  | 'size9x13'
  | 'id35x45';

export type LayoutDef =
  | { id: LayoutId; label: string; kind: 'grid'; cols: number; rows: number }
  | { id: LayoutId; label: string; kind: 'fixed'; widthMm: number; heightMm: number };

export const LAYOUTS: Record<LayoutId, LayoutDef> = {
  grid1: { id: 'grid1', label: '1 kép egy lapon', kind: 'grid', cols: 1, rows: 1 },
  grid2: { id: 'grid2', label: '2 kép egy lapon', kind: 'grid', cols: 1, rows: 2 },
  grid4: { id: 'grid4', label: '4 kép egy lapon', kind: 'grid', cols: 2, rows: 2 },
  grid6: { id: 'grid6', label: '6 kép egy lapon', kind: 'grid', cols: 2, rows: 3 },
  grid9: { id: 'grid9', label: '9 kép egy lapon', kind: 'grid', cols: 3, rows: 3 },
  size10x15: { id: 'size10x15', label: '10×15 cm-es képek', kind: 'fixed', widthMm: 100, heightMm: 150 },
  size13x18: { id: 'size13x18', label: '13×18 cm-es képek', kind: 'fixed', widthMm: 130, heightMm: 180 },
  size9x13: { id: 'size9x13', label: '9×13 cm-es képek', kind: 'fixed', widthMm: 90, heightMm: 130 },
  id35x45: { id: 'id35x45', label: 'Igazolványkép (3,5×4,5 cm)', kind: 'fixed', widthMm: 35, heightMm: 45 },
};

export const MARGIN_MM = 5;
export const GAP_MM = 3;
const EPS = 1e-6;

export function computeSlots(paper: PaperSize, layout: LayoutDef, borderless: boolean): Rect[] {
  const margin = borderless ? 0 : MARGIN_MM;
  const gap = borderless ? 0 : GAP_MM;
  const availW = paper.widthMm - 2 * margin;
  const availH = paper.heightMm - 2 * margin;
  const slots: Rect[] = [];

  if (layout.kind === 'grid') {
    const w = (availW - gap * (layout.cols - 1)) / layout.cols;
    const h = (availH - gap * (layout.rows - 1)) / layout.rows;
    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        slots.push({ x: margin + c * (w + gap), y: margin + r * (h + gap), w, h });
      }
    }
    return slots;
  }

  const fit = (w: number, h: number) => ({
    w,
    h,
    cols: Math.max(0, Math.floor((availW + gap + EPS) / (w + gap))),
    rows: Math.max(0, Math.floor((availH + gap + EPS) / (h + gap))),
  });
  const upright = fit(layout.widthMm, layout.heightMm);
  const sideways = fit(layout.heightMm, layout.widthMm);
  const best = sideways.cols * sideways.rows > upright.cols * upright.rows ? sideways : upright;
  if (best.cols * best.rows === 0) return [];

  const gridW = best.cols * best.w + (best.cols - 1) * gap;
  const gridH = best.rows * best.h + (best.rows - 1) * gap;
  const x0 = (paper.widthMm - gridW) / 2;
  const y0 = (paper.heightMm - gridH) / 2;
  for (let r = 0; r < best.rows; r++) {
    for (let c = 0; c < best.cols; c++) {
      slots.push({ x: x0 + c * (best.w + gap), y: y0 + r * (best.h + gap), w: best.w, h: best.h });
    }
  }
  return slots;
}

export interface LayoutItem {
  id: string;
  /** width / height of the item as it should appear upright */
  aspect: number;
  copies: number;
}

export interface Placement {
  itemId: string;
  slot: Rect;
  /** true when the item is turned 90° clockwise to match the slot orientation */
  rotate: boolean;
}

export interface PagePlan {
  placements: Placement[];
}

function orientation(ratio: number): 'landscape' | 'portrait' | 'square' {
  if (ratio > 1.01) return 'landscape';
  if (ratio < 0.99) return 'portrait';
  return 'square';
}

export function needsRotation(itemAspect: number, slot: Rect): boolean {
  const item = orientation(itemAspect);
  const box = orientation(slot.w / slot.h);
  return (item === 'landscape' && box === 'portrait') || (item === 'portrait' && box === 'landscape');
}

export function paginate(items: LayoutItem[], slots: Rect[]): PagePlan[] {
  if (slots.length === 0) return [];
  const pages: PagePlan[] = [];
  let current: Placement[] = [];
  for (const item of items) {
    const copies = Math.max(0, Math.floor(item.copies));
    for (let i = 0; i < copies; i++) {
      const slot = slots[current.length];
      current.push({ itemId: item.id, slot, rotate: needsRotation(item.aspect, slot) });
      if (current.length === slots.length) {
        pages.push({ placements: current });
        current = [];
      }
    }
  }
  if (current.length > 0) pages.push({ placements: current });
  return pages;
}
