# Wifi Nyomtató Webapp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An ad-free, installable web app (PWA) that lays out photos, PDF pages and phone-camera document scans onto paper and prints them through the phone's built-in Wi‑Fi printing (AirPrint / Android print service), with a PDF-share fallback.

**Architecture:** A framework-free TypeScript app built with Vite. Pure, unit-tested logic lives in `src/core` and `src/image` (layout maths, page ranges, perspective warp, scan filters). Every screen produces a `PrintJob`. One shared pipeline turns that job into page plans, which feed the on-screen preview, the hidden print DOM (`window.print()`) and the pdf-lib export. Everything runs on the device, and nothing is uploaded.

**Tech Stack:** TypeScript 5.6, Vite 6, Vitest 3, pdfjs-dist 4.10.38 (legacy build), pdf-lib 1.17.1, vite-plugin-pwa 0.21, GitHub Pages + GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-01-wifi-nyomtato-design.md`

## Global Constraints

- Target browsers: iOS Safari 16+ and Android Chrome 110+. The build target is `es2022` because pdf.js 4 uses top-level await.
- All UI text is in Hungarian.
- No ads, no analytics, no external network requests at runtime, and no file uploads. All processing happens on the device.
- Exact dependency versions: `pdf-lib` 1.17.1, `pdfjs-dist` 4.10.38 (import only from `pdfjs-dist/legacy/build/...`), `vite` ^6.0.7, `vite-plugin-pwa` ^0.21.1, `vitest` ^3.0.4, `typescript` ~5.6.3, `@types/node` ^20.17.0.
- `localStorage` is used only for settings, and every access is wrapped in try/catch.
- Vite `base: './'` so the app works under any GitHub Pages sub-path.
- Out of scope: Word (.docx) files, automatic edge detection, direct printer protocols (IPP/eSCL), user accounts.
- Every git commit message ends with the trailer line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (pass it as a second `-m`).
- Shell: the developer machine runs Windows with PowerShell. Commands below work in PowerShell.

## File Map

```
package.json, tsconfig.json, vite.config.ts, .gitignore, index.html
public/icons/                     – generated PNG icons (Task 14)
scripts/make-icons.mjs            – icon generator (Task 14)
src/main.ts                       – app bootstrap, bottom tabs
src/styles.css                    – all styles incl. print CSS
src/settings.ts                   – persisted user choices
src/job.ts                        – PrintJob model, planJob(), newId(), PRINT_DPI
src/resolve.ts                    – turns job items into image blobs/URLs (DOM)
src/types/pdfjs.d.ts              – type shim for the pdf.js legacy build
src/core/units.ts                 – mm/pt/px, paper sizes
src/core/layout.ts                – layouts, slots, pagination
src/core/drawBox.ts               – fit/fill/rotation maths for CSS and PDF
src/core/pageRange.ts             – "1-3, 5" parsing/formatting
src/core/homography.ts            – 4-point perspective maths, quads
src/image/pixels.ts               – PixelImage type
src/image/warp.ts                 – perspective warp on raw pixels
src/image/filters.ts              – document / b&w scan filters
src/image/load.ts                 – decode, downscale, JPEG encode (DOM)
src/image/transform.ts            – rotate + crop baking (DOM)
src/pdf/render.ts                 – pdf.js open + render page to JPEG (DOM)
src/output/pdfExport.ts           – pdf-lib document builder (pure, node-testable)
src/output/share.ts               – share sheet / download, file names
src/output/printDom.ts            – sheet DOM, print root, @page
src/ui/dom.ts                     – h(), toast, file picker, select, password dialog
src/ui/preview.ts                 – full-screen preview with Print and PDF buttons
src/ui/photosView.ts, cropEditor.ts, pdfView.ts, scanView.ts, cornerEditor.ts
tests/…                           – Vitest unit tests (node environment)
.github/workflows/deploy.yml      – GitHub Pages deployment
docs/teszteles.md, docs/kozzetetel.md
```

---

### Task 1: Project scaffold and units

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `src/core/units.ts`
- Test: `tests/core/units.test.ts`

**Interfaces:**
- Produces: `mmToPt(mm: number): number`, `mmToPx(mm: number, dpi: number): number`, `type PaperId = 'A4' | 'A5' | '10x15'`, `interface PaperSize { id; label; widthMm; heightMm }`, `PAPERS: Record<PaperId, PaperSize>`

- [ ] **Step 1: Create project files**

`package.json`:
```json
{
  "name": "wifi-nyomtato",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host",
    "test": "vitest run",
    "icons": "node scripts/make-icons.mjs"
  },
  "dependencies": {
    "pdf-lib": "1.17.1",
    "pdfjs-dist": "4.10.38"
  },
  "devDependencies": {
    "@types/node": "^20.17.0",
    "typescript": "~5.6.3",
    "vite": "^6.0.7",
    "vite-plugin-pwa": "^0.21.1",
    "vitest": "^3.0.4"
  }
}
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client", "node"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true
  },
  "include": ["src", "tests"]
}
```

`vite.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // pdf.js 4 uses top-level await, which needs an ES2022 target (iOS 15+, Chrome 89+).
  build: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
```

`.gitignore`:
```
node_modules/
dist/
dev-dist/
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: finishes without errors and creates `package-lock.json`.

- [ ] **Step 3: Write the failing test**

`tests/core/units.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { PAPERS, mmToPt, mmToPx } from '../../src/core/units';

describe('units', () => {
  it('converts millimetres to PDF points', () => {
    expect(mmToPt(25.4)).toBeCloseTo(72, 6);
    expect(mmToPt(210)).toBeCloseTo(595.28, 2);
  });

  it('converts millimetres to whole pixels at a given dpi', () => {
    expect(mmToPx(210, 200)).toBe(1654);
    expect(mmToPx(297, 200)).toBe(2339);
  });

  it('defines the supported papers in portrait orientation', () => {
    expect(PAPERS.A4).toMatchObject({ widthMm: 210, heightMm: 297 });
    expect(PAPERS.A5).toMatchObject({ widthMm: 148, heightMm: 210 });
    expect(PAPERS['10x15']).toMatchObject({ widthMm: 101.6, heightMm: 152.4 });
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/core/units.test.ts`
Expected: FAIL, cannot resolve `../../src/core/units`.

- [ ] **Step 5: Write the implementation**

`src/core/units.ts`:
```ts
export const MM_PER_INCH = 25.4;

export function mmToPt(mm: number): number {
  return (mm / MM_PER_INCH) * 72;
}

export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export type PaperId = 'A4' | 'A5' | '10x15';

export interface PaperSize {
  id: PaperId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PAPERS: Record<PaperId, PaperSize> = {
  A4: { id: 'A4', label: 'A4 (21×29,7 cm)', widthMm: 210, heightMm: 297 },
  A5: { id: 'A5', label: 'A5 (14,8×21 cm)', widthMm: 148, heightMm: 210 },
  '10x15': { id: '10x15', label: '10×15 cm fotópapír', widthMm: 101.6, heightMm: 152.4 },
};
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run tests/core/units.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 7: Commit**

```powershell
git add package.json package-lock.json tsconfig.json vite.config.ts .gitignore src/core/units.ts tests/core/units.test.ts
git commit -m "Projekt váz és mértékegységek" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Layout engine (slots and pagination)

**Files:**
- Create: `src/core/layout.ts`
- Test: `tests/core/layout.test.ts`

**Interfaces:**
- Consumes: `PaperSize` from `src/core/units.ts`
- Produces:
  - `interface Rect { x: number; y: number; w: number; h: number }` (mm, origin top-left)
  - `type FitMode = 'fill' | 'fit'`
  - `type LayoutId = 'grid1' | 'grid2' | 'grid4' | 'grid6' | 'grid9' | 'size10x15' | 'size13x18' | 'size9x13' | 'id35x45'`
  - `type LayoutDef`, `LAYOUTS: Record<LayoutId, LayoutDef>`, `MARGIN_MM = 5`, `GAP_MM = 3`
  - `computeSlots(paper: PaperSize, layout: LayoutDef, borderless: boolean): Rect[]`
  - `interface LayoutItem { id: string; aspect: number; copies: number }` (aspect = width / height)
  - `interface Placement { itemId: string; slot: Rect; rotate: boolean }`, `interface PagePlan { placements: Placement[] }`
  - `needsRotation(itemAspect: number, slot: Rect): boolean`
  - `paginate(items: LayoutItem[], slots: Rect[]): PagePlan[]`

- [ ] **Step 1: Write the failing test**

`tests/core/layout.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { LAYOUTS, computeSlots, needsRotation, paginate, type Rect } from '../../src/core/layout';
import { PAPERS } from '../../src/core/units';

const A4 = PAPERS.A4;

function expectRect(actual: Rect, expected: Rect) {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
  expect(actual.w).toBeCloseTo(expected.w, 6);
  expect(actual.h).toBeCloseTo(expected.h, 6);
}

describe('computeSlots – grids', () => {
  it('grid1 fills the printable area inside a 5 mm margin', () => {
    expect(computeSlots(A4, LAYOUTS.grid1, false)).toEqual([{ x: 5, y: 5, w: 200, h: 287 }]);
  });

  it('grid1 borderless covers the whole sheet', () => {
    expect(computeSlots(A4, LAYOUTS.grid1, true)).toEqual([{ x: 0, y: 0, w: 210, h: 297 }]);
  });

  it('grid2 stacks two landscape slots with a 3 mm gap', () => {
    expect(computeSlots(A4, LAYOUTS.grid2, false)).toEqual([
      { x: 5, y: 5, w: 200, h: 142 },
      { x: 5, y: 150, w: 200, h: 142 },
    ]);
  });

  it('grid4 is 2×2 in reading order', () => {
    const s = computeSlots(A4, LAYOUTS.grid4, false);
    expect(s).toHaveLength(4);
    expect(s[0]).toEqual({ x: 5, y: 5, w: 98.5, h: 142 });
    expect(s[1]).toEqual({ x: 106.5, y: 5, w: 98.5, h: 142 });
    expect(s[2]).toEqual({ x: 5, y: 150, w: 98.5, h: 142 });
  });

  it('grid6 and grid9 have the right slot counts', () => {
    expect(computeSlots(A4, LAYOUTS.grid6, false)).toHaveLength(6);
    expect(computeSlots(A4, LAYOUTS.grid9, false)).toHaveLength(9);
  });
});

describe('computeSlots – fixed sizes', () => {
  it('fits 30 ID photos on A4, centred', () => {
    const s = computeSlots(A4, LAYOUTS.id35x45, false);
    expect(s).toHaveLength(30);
    expectRect(s[0], { x: 11.5, y: 6, w: 35, h: 45 });
    expect(s[1].x).toBeCloseTo(49.5, 6);
  });

  it('turns 10×15 photos sideways on A4 to fit two', () => {
    const s = computeSlots(A4, LAYOUTS.size10x15, false);
    expect(s).toHaveLength(2);
    expectRect(s[0], { x: 30, y: 47, w: 150, h: 100 });
    expectRect(s[1], { x: 30, y: 150, w: 150, h: 100 });
  });

  it('fits two 13×18 and four 9×13 photos on A4', () => {
    const big = computeSlots(A4, LAYOUTS.size13x18, false);
    expect(big).toHaveLength(2);
    expectRect(big[0], { x: 15, y: 17, w: 180, h: 130 });
    const small = computeSlots(A4, LAYOUTS.size9x13, false);
    expect(small).toHaveLength(4);
    expectRect(small[0], { x: 13.5, y: 17, w: 90, h: 130 });
  });

  it('returns no slots when the size does not fit the paper', () => {
    expect(computeSlots(PAPERS['10x15'], LAYOUTS.size10x15, false)).toEqual([]);
  });

  it('fits a 10×15 photo on 10×15 paper when borderless', () => {
    const s = computeSlots(PAPERS['10x15'], LAYOUTS.size10x15, true);
    expect(s).toHaveLength(1);
    expectRect(s[0], { x: 0.8, y: 1.2, w: 100, h: 150 });
  });
});

describe('needsRotation', () => {
  const landscapeSlot = { x: 0, y: 0, w: 200, h: 142 };
  const portraitSlot = { x: 0, y: 0, w: 98.5, h: 142 };

  it('rotates portrait items into landscape slots and vice versa', () => {
    expect(needsRotation(0.75, landscapeSlot)).toBe(true);
    expect(needsRotation(1.5, portraitSlot)).toBe(true);
  });

  it('keeps matching orientations and square items as they are', () => {
    expect(needsRotation(1.5, landscapeSlot)).toBe(false);
    expect(needsRotation(0.7, portraitSlot)).toBe(false);
    expect(needsRotation(1, landscapeSlot)).toBe(false);
  });
});

describe('paginate', () => {
  const slots2 = computeSlots(A4, LAYOUTS.grid2, false);

  it('expands copies and fills pages in order', () => {
    const pages = paginate(
      [
        { id: 'a', aspect: 1.5, copies: 2 },
        { id: 'b', aspect: 1.5, copies: 1 },
      ],
      slots2,
    );
    expect(pages).toHaveLength(2);
    expect(pages[0].placements.map((p) => p.itemId)).toEqual(['a', 'a']);
    expect(pages[1].placements.map((p) => p.itemId)).toEqual(['b']);
    expect(pages[1].placements[0].slot).toEqual(slots2[0]);
  });

  it('marks rotation per placement', () => {
    const [page] = paginate([{ id: 'p', aspect: 0.75, copies: 1 }], slots2);
    expect(page.placements[0].rotate).toBe(true);
  });

  it('skips items with zero copies and returns nothing without slots', () => {
    expect(paginate([{ id: 'a', aspect: 1, copies: 0 }], slots2)).toEqual([]);
    expect(paginate([{ id: 'a', aspect: 1, copies: 3 }], [])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/layout.test.ts`
Expected: FAIL, cannot resolve `../../src/core/layout`.

- [ ] **Step 3: Write the implementation**

`src/core/layout.ts`:
```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/layout.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Commit**

```powershell
git add src/core/layout.ts tests/core/layout.test.ts
git commit -m "Lapra rendezés: elrendezések, helyek, lapozás" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Draw boxes (fit/fill and rotation for CSS and PDF)

**Files:**
- Create: `src/core/drawBox.ts`
- Test: `tests/core/drawBox.test.ts`

**Interfaces:**
- Consumes: `Rect`, `FitMode` from `src/core/layout.ts`; `mmToPt` from `src/core/units.ts`
- Produces:
  - `placeContent(contentW, contentH, boxW, boxH, fit: FitMode): Rect` (relative to the box)
  - `interface DrawBox { left; top; width; height; rotate: boolean }` (mm). `left`/`top` are the page position of the **visual** bounding box. `width`/`height` are the content size **before** rotation. When `rotate`, the visual box is `height × width`.
  - `computeDrawBox(slot: Rect, contentW: number, contentH: number, fit: FitMode, rotate: boolean): DrawBox`
  - `interface CssDraw { left; top; width; height; transform: string }`, `toCssDraw(box: DrawBox): CssDraw`
  - `interface PdfDraw { x; y; width; height; rotateDeg: number }` (points, PDF origin bottom-left), `toPdfDraw(box: DrawBox, pageHeightMm: number): PdfDraw`

- [ ] **Step 1: Write the failing test**

`tests/core/drawBox.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { computeDrawBox, placeContent, toCssDraw, toPdfDraw } from '../../src/core/drawBox';
import { mmToPt } from '../../src/core/units';

describe('placeContent', () => {
  it('fit keeps the whole content visible and centres it', () => {
    expect(placeContent(400, 200, 100, 100, 'fit')).toEqual({ x: 0, y: 25, w: 100, h: 50 });
  });

  it('fill covers the box and overflows symmetrically', () => {
    expect(placeContent(400, 200, 100, 100, 'fill')).toEqual({ x: -50, y: 0, w: 200, h: 100 });
  });
});

describe('computeDrawBox', () => {
  const slot = { x: 10, y: 20, w: 100, h: 50 };

  it('places unrotated content inside the slot', () => {
    expect(computeDrawBox(slot, 200, 100, 'fit', false)).toEqual({ left: 10, top: 20, width: 100, height: 50, rotate: false });
  });

  it('places rotated content using the sideways slot', () => {
    expect(computeDrawBox(slot, 40, 100, 'fit', true)).toEqual({ left: 10, top: 25, width: 40, height: 100, rotate: true });
  });
});

describe('toCssDraw', () => {
  it('passes unrotated boxes through', () => {
    expect(toCssDraw({ left: 1, top: 2, width: 3, height: 4, rotate: false })).toEqual({
      left: 1, top: 2, width: 3, height: 4, transform: 'none',
    });
  });

  it('centres the unrotated element on the visual box before turning it 90°', () => {
    expect(toCssDraw({ left: 10, top: 25, width: 40, height: 100, rotate: true })).toEqual({
      left: 40, top: -5, width: 40, height: 100, transform: 'rotate(90deg)',
    });
  });
});

describe('toPdfDraw', () => {
  it('flips the y axis for unrotated boxes', () => {
    const d = toPdfDraw({ left: 0, top: 0, width: 25.4, height: 25.4, rotate: false }, 297);
    expect(d.x).toBeCloseTo(0, 6);
    expect(d.y).toBeCloseTo(mmToPt(297) - 72, 6);
    expect(d.width).toBeCloseTo(72, 6);
    expect(d.height).toBeCloseTo(72, 6);
    expect(d.rotateDeg).toBe(0);
  });

  it('anchors rotated boxes at the visual top-left and turns clockwise', () => {
    const d = toPdfDraw({ left: 10, top: 25, width: 40, height: 100, rotate: true }, 297);
    expect(d.x).toBeCloseTo(mmToPt(10), 6);
    expect(d.y).toBeCloseTo(mmToPt(272), 6);
    expect(d.width).toBeCloseTo(mmToPt(40), 6);
    expect(d.height).toBeCloseTo(mmToPt(100), 6);
    expect(d.rotateDeg).toBe(-90);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/drawBox.test.ts`
Expected: FAIL, cannot resolve `../../src/core/drawBox`.

- [ ] **Step 3: Write the implementation**

`src/core/drawBox.ts`:
```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/drawBox.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/core/drawBox.ts tests/core/drawBox.test.ts
git commit -m "Kitöltés, teljes kép és forgatás számítása" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Page ranges

**Files:**
- Create: `src/core/pageRange.ts`
- Test: `tests/core/pageRange.test.ts`

**Interfaces:**
- Produces:
  - `type RangeResult = { ok: true; pages: number[] } | { ok: false; error: string }`
  - `parsePageRange(input: string, pageCount: number): RangeResult` (1-based, sorted, unique; empty input means all pages)
  - `formatPageRange(pages: number[]): string` (e.g. `"1-3, 5"`)

- [ ] **Step 1: Write the failing test**

`tests/core/pageRange.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { formatPageRange, parsePageRange } from '../../src/core/pageRange';

describe('parsePageRange', () => {
  it('treats empty input as every page', () => {
    expect(parsePageRange('  ', 4)).toEqual({ ok: true, pages: [1, 2, 3, 4] });
  });

  it('parses single pages and ranges', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual({ ok: true, pages: [1, 2, 3, 5] });
  });

  it('supports open ranges and en dashes', () => {
    expect(parsePageRange('8-', 10)).toEqual({ ok: true, pages: [8, 9, 10] });
    expect(parsePageRange('-2', 10)).toEqual({ ok: true, pages: [1, 2] });
    expect(parsePageRange('2–4', 10)).toEqual({ ok: true, pages: [2, 3, 4] });
  });

  it('sorts and removes duplicates', () => {
    expect(parsePageRange('3,1;3', 5)).toEqual({ ok: true, pages: [1, 3] });
  });

  it('rejects pages outside the document', () => {
    expect(parsePageRange('0', 10).ok).toBe(false);
    expect(parsePageRange('12', 10).ok).toBe(false);
    expect(parsePageRange('5-2', 10).ok).toBe(false);
  });

  it('rejects malformed input with a Hungarian message', () => {
    const result = parsePageRange('abc', 10);
    expect(result).toEqual({ ok: false, error: 'Hibás rész: „abc”' });
    expect(parsePageRange('-', 10).ok).toBe(false);
    expect(parsePageRange(',', 10)).toEqual({ ok: false, error: 'Nincs kiválasztott oldal.' });
  });
});

describe('formatPageRange', () => {
  it('collapses consecutive pages', () => {
    expect(formatPageRange([7, 1, 2, 3, 5, 8])).toBe('1-3, 5, 7-8');
  });

  it('returns an empty string for no pages', () => {
    expect(formatPageRange([])).toBe('');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/pageRange.test.ts`
Expected: FAIL, cannot resolve `../../src/core/pageRange`.

- [ ] **Step 3: Write the implementation**

`src/core/pageRange.ts`:
```ts
export type RangeResult = { ok: true; pages: number[] } | { ok: false; error: string };

export function parsePageRange(input: string, pageCount: number): RangeResult {
  const text = input.replace(/\s+/g, '');
  if (text === '') {
    return { ok: true, pages: Array.from({ length: pageCount }, (_, i) => i + 1) };
  }
  const pages = new Set<number>();
  for (const part of text.split(/[,;]/)) {
    if (part === '') continue;
    let from: number;
    let to: number;
    const range = /^(\d*)[-–](\d*)$/.exec(part);
    if (range) {
      if (range[1] === '' && range[2] === '') return { ok: false, error: `Hibás rész: „${part}”` };
      from = range[1] === '' ? 1 : Number(range[1]);
      to = range[2] === '' ? pageCount : Number(range[2]);
    } else if (/^\d+$/.test(part)) {
      from = Number(part);
      to = from;
    } else {
      return { ok: false, error: `Hibás rész: „${part}”` };
    }
    if (from < 1 || to > pageCount || from > to) {
      return { ok: false, error: `A(z) „${part}” nincs a dokumentumban (1–${pageCount}. oldal).` };
    }
    for (let p = from; p <= to; p++) pages.add(p);
  }
  if (pages.size === 0) return { ok: false, error: 'Nincs kiválasztott oldal.' };
  return { ok: true, pages: [...pages].sort((a, b) => a - b) };
}

export function formatPageRange(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/pageRange.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/core/pageRange.ts tests/core/pageRange.test.ts
git commit -m "Oldaltartományok feldolgozása" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Homography and perspective warp

**Files:**
- Create: `src/core/homography.ts`, `src/image/pixels.ts`, `src/image/warp.ts`
- Test: `tests/core/homography.test.ts`, `tests/image/warp.test.ts`

**Interfaces:**
- Produces:
  - `interface Point { x: number; y: number }`, `type Quad = [Point, Point, Point, Point]` (top-left, top-right, bottom-right, bottom-left)
  - `type Homography = number[]` (9 entries, row-major)
  - `computeHomography(from: Quad, to: Quad): Homography` (throws `Error('Degenerate quad')` for collinear points)
  - `applyHomography(H: Homography, p: Point): Point`
  - `fullQuad(w: number, h: number): Quad`, `defaultQuad(w: number, h: number): Quad` (8% inset)
  - `isLandscapeQuad(q: Quad): boolean`
  - `interface PixelImage { data: Uint8ClampedArray; width: number; height: number }` (RGBA)
  - `warpPerspective(src: PixelImage, quad: Quad, outW: number, outH: number): PixelImage`

- [ ] **Step 1: Write the failing tests**

`tests/core/homography.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  applyHomography, computeHomography, defaultQuad, fullQuad, isLandscapeQuad, type Quad,
} from '../../src/core/homography';

const unit: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

describe('computeHomography', () => {
  it('maps a square onto a scaled square', () => {
    const H = computeHomography(unit, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }]);
    const p = applyHomography(H, { x: 0.5, y: 0.5 });
    expect(p.x).toBeCloseTo(1, 9);
    expect(p.y).toBeCloseTo(1, 9);
  });

  it('maps every corner exactly for a perspective quad', () => {
    const target: Quad = [{ x: 10, y: 5 }, { x: 90, y: 15 }, { x: 80, y: 120 }, { x: 5, y: 100 }];
    const H = computeHomography(unit, target);
    unit.forEach((corner, i) => {
      const p = applyHomography(H, corner);
      expect(p.x).toBeCloseTo(target[i].x, 6);
      expect(p.y).toBeCloseTo(target[i].y, 6);
    });
  });

  it('throws for a degenerate quad', () => {
    const line: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
    expect(() => computeHomography(line, unit)).toThrow('Degenerate quad');
  });
});

describe('quads', () => {
  it('fullQuad uses the image corners', () => {
    expect(fullQuad(100, 50)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]);
  });

  it('defaultQuad is inset by 8%', () => {
    expect(defaultQuad(100, 50)[0]).toEqual({ x: 8, y: 4 });
    expect(defaultQuad(100, 50)[2]).toEqual({ x: 92, y: 46 });
  });

  it('detects landscape documents from average edge lengths', () => {
    expect(isLandscapeQuad(fullQuad(300, 200))).toBe(true);
    expect(isLandscapeQuad(fullQuad(200, 300))).toBe(false);
  });
});
```

`tests/image/warp.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { warpPerspective } from '../../src/image/warp';
import type { PixelImage } from '../../src/image/pixels';

function image(width: number, height: number, pixel: (x: number, y: number) => number[]): PixelImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
}

describe('warpPerspective', () => {
  it('returns the same pixels for the identity quad', () => {
    const src = image(2, 2, (x, y) => [x * 100, y * 100, 50, 255]);
    const out = warpPerspective(src, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], 2, 2);
    expect([...out.data]).toEqual([...src.data]);
  });

  it('extracts only the region inside the quad', () => {
    const src = image(4, 4, (x) => (x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
    const out = warpPerspective(src, [{ x: 2, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 2, y: 3 }], 2, 2);
    expect(out.width).toBe(2);
    expect(out.height).toBe(2);
    expect([...out.data].every((v) => v === 255)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/core/homography.test.ts tests/image/warp.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Write the implementation**

`src/core/homography.ts`:
```ts
export interface Point {
  x: number;
  y: number;
}

/** Corners in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

/** 3×3 matrix, row-major, last entry 1. */
export type Homography = number[];

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) throw new Error('Degenerate quad');
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

export function computeHomography(from: Quad, to: Quad): Homography {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(A, b), 1];
}

export function applyHomography(H: Homography, p: Point): Point {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  };
}

export function fullQuad(w: number, h: number): Quad {
  return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
}

export function defaultQuad(w: number, h: number): Quad {
  const mx = w * 0.08;
  const my = h * 0.08;
  return [{ x: mx, y: my }, { x: w - mx, y: my }, { x: w - mx, y: h - my }, { x: mx, y: h - my }];
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function isLandscapeQuad(q: Quad): boolean {
  const width = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
  const height = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
  return width > height;
}
```

`src/image/pixels.ts`:
```ts
/** Raw RGBA pixels, the same layout as ImageData but usable outside the browser. */
export interface PixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
```

`src/image/warp.ts`:
```ts
import { computeHomography, type Quad } from '../core/homography';
import type { PixelImage } from './pixels';

/** Straightens the quad area of `src` into an outW × outH image (bilinear sampling). */
export function warpPerspective(src: PixelImage, quad: Quad, outW: number, outH: number): PixelImage {
  const H = computeHomography(
    [{ x: 0, y: 0 }, { x: outW - 1, y: 0 }, { x: outW - 1, y: outH - 1 }, { x: 0, y: outH - 1 }],
    quad,
  );
  const out = new Uint8ClampedArray(outW * outH * 4);
  const { data, width, height } = src;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const w = H[6] * x + H[7] * y + H[8];
      const sx = Math.min(Math.max((H[0] * x + H[1] * y + H[2]) / w, 0), width - 1);
      const sy = Math.min(Math.max((H[3] * x + H[4] * y + H[5]) / w, 0), height - 1);
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(x0 + 1, width - 1);
      const y1 = Math.min(y0 + 1, height - 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;
      const o = (y * outW + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = data[i00 + c] * (1 - fx) + data[i10 + c] * fx;
        const bottom = data[i01 + c] * (1 - fx) + data[i11 + c] * fx;
        out[o + c] = top * (1 - fy) + bottom * fy;
      }
    }
  }
  return { data: out, width: outW, height: outH };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/core/homography.test.ts tests/image/warp.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/core/homography.ts src/image/pixels.ts src/image/warp.ts tests/core/homography.test.ts tests/image/warp.test.ts
git commit -m "Perspektíva-korrekció" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Scan filters

**Files:**
- Create: `src/image/filters.ts`
- Test: `tests/image/filters.test.ts`

**Interfaces:**
- Consumes: `PixelImage` from `src/image/pixels.ts`
- Produces:
  - `SCAN_FILTERS = ['color', 'document', 'bw'] as const`, `type ScanFilter = (typeof SCAN_FILTERS)[number]`
  - `toGray(img: PixelImage): Float32Array`
  - `boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array`
  - `applyFilter(img: PixelImage, filter: ScanFilter): PixelImage` (always returns a new image)

- [ ] **Step 1: Write the failing test**

`tests/image/filters.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { applyFilter, boxBlur, toGray } from '../../src/image/filters';
import type { PixelImage } from '../../src/image/pixels';

/** 20×20 shadowed grey "paper" (180) with a dark 2×2 "letter" (40) in the middle. */
function shadowedPage(): PixelImage {
  const width = 20;
  const height = 20;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = x >= 9 && x <= 10 && y >= 9 && y <= 10 ? 40 : 180;
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const at = (img: PixelImage, x: number, y: number) => img.data[(y * img.width + x) * 4];

describe('toGray', () => {
  it('uses luminance weights', () => {
    const img = { data: new Uint8ClampedArray([255, 0, 0, 255]), width: 1, height: 1 };
    expect(toGray(img)[0]).toBeCloseTo(0.299 * 255, 3);
  });
});

describe('boxBlur', () => {
  it('keeps constant images constant', () => {
    const out = boxBlur(new Float32Array(9).fill(7), 3, 3, 1);
    expect([...out]).toEqual(new Array(9).fill(7));
  });

  it('averages within the clamped window', () => {
    expect([...boxBlur(new Float32Array([0, 3, 6]), 3, 1, 1)]).toEqual([1.5, 3, 4.5]);
  });
});

describe('applyFilter', () => {
  it('color returns an unchanged copy', () => {
    const src = shadowedPage();
    const out = applyFilter(src, 'color');
    expect(out).not.toBe(src);
    expect([...out.data]).toEqual([...src.data]);
  });

  it('document whitens the shadowed background and keeps text dark', () => {
    const out = applyFilter(shadowedPage(), 'document');
    expect(at(out, 0, 0)).toBe(255);
    expect(at(out, 9, 9)).toBeLessThan(60);
  });

  it('bw produces pure black and white', () => {
    const out = applyFilter(shadowedPage(), 'bw');
    expect(at(out, 0, 0)).toBe(255);
    expect(at(out, 9, 9)).toBe(0);
    expect(out.data[3]).toBe(255);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/image/filters.test.ts`
Expected: FAIL, cannot resolve `../../src/image/filters`.

- [ ] **Step 3: Write the implementation**

`src/image/filters.ts`:
```ts
import type { PixelImage } from './pixels';

export const SCAN_FILTERS = ['color', 'document', 'bw'] as const;
export type ScanFilter = (typeof SCAN_FILTERS)[number];

export function toGray(img: PixelImage): Float32Array {
  const out = new Float32Array(img.width * img.height);
  for (let i = 0; i < out.length; i++) {
    const o = i * 4;
    out[i] = 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2];
  }
  return out;
}

/** Mean filter over a (2r+1)² window, clamped at the edges, using an integral image. */
export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const stride = w + 1;
  const integral = new Float64Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      rowSum += src[y * w + x];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      out[y * w + x] = sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
    }
  }
  return out;
}

/** Divides out uneven lighting: paper becomes ~255, ink stays dark. */
function normalizedGray(img: PixelImage): Float32Array {
  const gray = toGray(img);
  const radius = Math.max(8, Math.round(Math.min(img.width, img.height) / 20));
  const background = boxBlur(gray, img.width, img.height, radius);
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    out[i] = Math.min(255, (gray[i] / Math.max(background[i], 1)) * 255);
  }
  return out;
}

const DOC_BLACK = 100;
const DOC_WHITE = 235;
const BW_THRESHOLD = 180;

export function applyFilter(img: PixelImage, filter: ScanFilter): PixelImage {
  if (filter === 'color') {
    return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
  }
  const norm = normalizedGray(img);
  const data = new Uint8ClampedArray(img.data.length);
  for (let i = 0; i < norm.length; i++) {
    const v =
      filter === 'bw'
        ? norm[i] >= BW_THRESHOLD ? 255 : 0
        : ((norm[i] - DOC_BLACK) * 255) / (DOC_WHITE - DOC_BLACK);
    const o = i * 4;
    data[o] = v;
    data[o + 1] = v;
    data[o + 2] = v;
    data[o + 3] = 255;
  }
  return { data, width: img.width, height: img.height };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/image/filters.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/image/filters.ts tests/image/filters.test.ts
git commit -m "Szkennelési szűrők" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Saved settings

**Files:**
- Create: `src/settings.ts`
- Test: `tests/settings.test.ts`

**Interfaces:**
- Consumes: `PAPERS`, `PaperId` (units), `LAYOUTS`, `LayoutId` (layout), `SCAN_FILTERS`, `ScanFilter` (filters)
- Produces:
  - `interface Settings { paperId: PaperId; layoutId: LayoutId; borderless: boolean; pdfPerPage: 1 | 2 | 4; scanFilter: ScanFilter }`
  - `DEFAULT_SETTINGS: Settings`
  - `loadSettings(): Settings`, `saveSettings(patch: Partial<Settings>): Settings`

- [ ] **Step 1: Write the failing test**

`tests/settings.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/settings';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    raw: map,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('settings', () => {
  it('falls back to defaults when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings({ borderless: true })).not.toThrow();
  });

  it('round-trips saved values', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    saveSettings({ paperId: '10x15', layoutId: 'id35x45', pdfPerPage: 2 });
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, paperId: '10x15', layoutId: 'id35x45', pdfPerPage: 2 });
  });

  it('replaces corrupt or unknown values with defaults', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    storage.raw.set('wifi-nyomtato.settings.v1', '{"layoutId":"nope","borderless":"yes","scanFilter":"bw"}');
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, scanFilter: 'bw' });
    storage.raw.set('wifi-nyomtato.settings.v1', 'not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/settings.test.ts`
Expected: FAIL, cannot resolve `../src/settings`.

- [ ] **Step 3: Write the implementation**

`src/settings.ts`:
```ts
import { LAYOUTS, type LayoutId } from './core/layout';
import { PAPERS, type PaperId } from './core/units';
import { SCAN_FILTERS, type ScanFilter } from './image/filters';

export interface Settings {
  paperId: PaperId;
  layoutId: LayoutId;
  borderless: boolean;
  pdfPerPage: 1 | 2 | 4;
  scanFilter: ScanFilter;
}

export const DEFAULT_SETTINGS: Settings = {
  paperId: 'A4',
  layoutId: 'grid1',
  borderless: false,
  pdfPerPage: 1,
  scanFilter: 'document',
};

const KEY = 'wifi-nyomtato.settings.v1';

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function sanitize(raw: Record<string, unknown>): Settings {
  return {
    paperId: oneOf(raw.paperId, Object.keys(PAPERS) as PaperId[], DEFAULT_SETTINGS.paperId),
    layoutId: oneOf(raw.layoutId, Object.keys(LAYOUTS) as LayoutId[], DEFAULT_SETTINGS.layoutId),
    borderless: oneOf(raw.borderless, [true, false], DEFAULT_SETTINGS.borderless),
    pdfPerPage: oneOf(raw.pdfPerPage, [1, 2, 4] as const, DEFAULT_SETTINGS.pdfPerPage),
    scanFilter: oneOf(raw.scanFilter, SCAN_FILTERS, DEFAULT_SETTINGS.scanFilter),
  };
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_SETTINGS };
    return sanitize(parsed as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: settings simply are not remembered.
  }
  return next;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/settings.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the whole suite and typecheck**

Run: `npm test` then `npx tsc --noEmit`
Expected: all tests PASS, no type errors.

- [ ] **Step 6: Commit**

```powershell
git add src/settings.ts tests/settings.test.ts
git commit -m "Beállítások mentése" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: App shell (HTML, styles, DOM helpers, tabs)

**Files:**
- Create: `index.html`, `src/styles.css`, `src/ui/dom.ts`, `src/main.ts`, `src/ui/photosView.ts`, `src/ui/pdfView.ts`, `src/ui/scanView.ts` (the last three are placeholders that later tasks replace completely)

**Interfaces:**
- Produces (in `src/ui/dom.ts`):
  - `h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, unknown>, ...children: Array<Node | string | null | undefined | false>): HTMLElementTagNameMap[K]`. `class` sets className. `on<event>` functions become listeners. `true` adds an empty attribute. `false`/`null`/`undefined` are skipped. Everything else becomes a string attribute.
  - `toast(message: string, kind?: 'info' | 'error'): void`
  - `errorMessage(e: unknown): string`
  - `pickFiles(accept: string, options?: { multiple?: boolean; capture?: boolean }): Promise<File[]>`
  - `select<T extends string>(options: { value: T; label: string; disabled?: boolean }[], value: T, onChange: (v: T) => void): HTMLSelectElement`
  - `askPassword(wrong: boolean): Promise<string | null>`
  - `isStandalone(): boolean`
- Produces: `createPhotosView(): HTMLElement`, `createPdfView(): HTMLElement`, `createScanView(): HTMLElement`

- [ ] **Step 1: Create `index.html`**

```html
<!doctype html>
<html lang="hu">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#2563eb" />
    <meta name="description" content="Reklámmentes nyomtatás fotókhoz, PDF-ekhez és szkennelt dokumentumokhoz." />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Nyomtató" />
    <link rel="apple-touch-icon" href="icons/apple-touch-icon.png" />
    <link rel="icon" type="image/png" href="icons/icon-192.png" />
    <title>Nyomtató</title>
  </head>
  <body>
    <div id="app"></div>
    <div id="print-root" aria-hidden="true"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Create `src/styles.css`**

```css
:root {
  --bg: #f5f6f8;
  --surface: #ffffff;
  --text: #1b1f24;
  --muted: #5f6b7a;
  --border: #dde2e8;
  --primary: #2563eb;
  --primary-text: #ffffff;
  --danger: #c62828;
  --shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
  color-scheme: light dark;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111418;
    --surface: #1c2128;
    --text: #e8ecf1;
    --muted: #9aa5b1;
    --border: #2f3742;
    --primary: #4f8cff;
    --shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  }
}

* { box-sizing: border-box; }

html, body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 16px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  -webkit-text-size-adjust: 100%;
}

#app { min-height: 100dvh; display: flex; flex-direction: column; }
.topbar { padding: calc(env(safe-area-inset-top) + 12px) 16px 8px; }
.topbar h1 { margin: 0; font-size: 22px; }
.view { flex: 1; padding: 8px 16px calc(140px + env(safe-area-inset-bottom)); }

.tabs {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
  display: flex; background: var(--surface); border-top: 1px solid var(--border);
  padding-bottom: env(safe-area-inset-bottom);
}
.tabs button { flex: 1; border: 0; border-radius: 0; background: none; color: var(--muted); padding: 12px 4px; font-size: 15px; }
.tabs button.active { color: var(--primary); font-weight: 600; }

button {
  font: inherit; color: var(--text); background: var(--surface);
  border: 1px solid var(--border); border-radius: 10px;
  padding: 10px 14px; min-height: 44px; cursor: pointer;
}
button:disabled { opacity: 0.5; cursor: default; }
button.primary { background: var(--primary); border-color: var(--primary); color: var(--primary-text); font-weight: 600; }
button.ghost { background: none; border-color: transparent; }
button.danger { color: var(--danger); }
button.small { min-height: 36px; padding: 6px 10px; font-size: 14px; }

select, input[type="text"], input[type="password"] {
  font: inherit; width: 100%; min-height: 44px; padding: 10px;
  color: var(--text); background: var(--surface);
  border: 1px solid var(--border); border-radius: 10px;
}

.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.stack { display: flex; flex-direction: column; gap: 12px; }
.grow { flex: 1; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 12px; box-shadow: var(--shadow); }
label.field { display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: var(--muted); }
.check { display: flex; gap: 8px; align-items: center; }
.muted { color: var(--muted); font-size: 14px; margin: 0; }
.error-text { color: var(--danger); }
.empty { text-align: center; padding: 32px 8px; color: var(--muted); }

.bottom-action { position: fixed; left: 16px; right: 16px; bottom: calc(60px + env(safe-area-inset-bottom)); z-index: 9; }
.bottom-action button { width: 100%; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2); }

.item-row { display: flex; gap: 12px; align-items: center; }
.thumb { width: 72px; height: 72px; flex: none; object-fit: cover; border-radius: 8px; background: var(--border); }
.thumb.doc { object-fit: contain; background: #fff; }
.stepper { display: flex; align-items: center; gap: 4px; }
.stepper span { min-width: 2ch; text-align: center; }

.page-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }
.page-thumb { position: relative; padding: 0; min-height: 0; overflow: hidden; border: 2px solid transparent; border-radius: 8px; background: var(--surface); }
.page-thumb img, .thumb-placeholder { display: block; width: 100%; }
.thumb-placeholder { background: var(--border); }
.page-thumb.selected { border-color: var(--primary); }
.page-thumb .num { position: absolute; right: 4px; bottom: 4px; padding: 1px 6px; border-radius: 6px; font-size: 12px; color: #fff; background: rgba(0, 0, 0, 0.6); }
.page-thumb.selected .num { background: var(--primary); }

.overlay { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; background: var(--bg); }
.overlay.dialog { background: rgba(0, 0, 0, 0.5); align-items: center; justify-content: center; padding: 16px; }
.dialog-card { width: 100%; max-width: 360px; }
.overlay-bar { display: flex; align-items: center; gap: 8px; padding: calc(env(safe-area-inset-top) + 8px) 12px 8px; background: var(--surface); border-bottom: 1px solid var(--border); }
.overlay-body { flex: 1; overflow: auto; padding: 16px; }
.overlay-actions { display: flex; gap: 8px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); background: var(--surface); border-top: 1px solid var(--border); }
.overlay-actions button { flex: 1; }
.tip { margin: 0; padding: 8px 16px; font-size: 14px; color: var(--muted); }

.sheet-wrap { position: relative; width: 100%; max-width: 420px; margin: 0 auto 16px; overflow: hidden; background: #fff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.sheet-wrap .sheet { position: absolute; top: 0; left: 0; transform-origin: top left; }
.sheet { position: relative; overflow: hidden; background: #fff; }
.slot { position: absolute; overflow: hidden; }
.slot img { position: absolute; max-width: none; transform-origin: center center; }

.toast { position: fixed; left: 16px; right: 16px; top: calc(env(safe-area-inset-top) + 12px); z-index: 200; padding: 12px 14px; border-radius: 12px; color: #fff; background: #1b1f24; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3); }
.toast.error { background: var(--danger); }

.editor-stage { position: relative; margin: 0 auto; touch-action: none; user-select: none; -webkit-user-select: none; }
.editor-stage > img, .editor-stage > canvas.base { display: block; width: 100%; height: auto; }
.editor-stage > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.crop-stage { overflow: hidden; }
.crop-box { position: absolute; border: 2px solid #fff; box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.5); pointer-events: none; }
.handle { position: absolute; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; border: 3px solid var(--primary); background: rgba(255, 255, 255, 0.35); touch-action: none; }
.magnifier { position: fixed; top: calc(env(safe-area-inset-top) + 64px); right: 16px; z-index: 150; display: none; width: 120px; height: 120px; border-radius: 50%; border: 3px solid var(--primary); pointer-events: none; }

#print-root { display: none; }

@media print {
  html, body { background: #fff !important; }
  body > *:not(#print-root) { display: none !important; }
  #print-root { display: block !important; }
  #print-root .sheet { break-after: page; page-break-after: always; }
  #print-root .sheet:last-child { break-after: auto; page-break-after: auto; }
}
```

- [ ] **Step 3: Create `src/ui/dom.ts`**

```ts
type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) el.append(child);
  }
  return el;
}

let toastTimer = 0;

export function toast(message: string, kind: 'info' | 'error' = 'info'): void {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: `toast ${kind}`, role: 'status' }, message);
  document.body.append(el);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3500);
}

export function errorMessage(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Váratlan hiba történt.';
}

export function pickFiles(accept: string, options: { multiple?: boolean; capture?: boolean } = {}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = h('input', {
      type: 'file',
      accept,
      multiple: options.multiple === true,
      capture: options.capture ? 'environment' : undefined,
    });
    input.style.display = 'none';
    document.body.append(input);
    const done = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => done([...(input.files ?? [])]));
    input.addEventListener('cancel', () => done([]));
    input.click();
  });
}

export function select<T extends string>(
  options: { value: T; label: string; disabled?: boolean }[],
  value: T,
  onChange: (v: T) => void,
): HTMLSelectElement {
  const el = h(
    'select',
    { onchange: () => onChange(el.value as T) },
    ...options.map((o) => h('option', { value: o.value, disabled: o.disabled === true }, o.label)),
  );
  el.value = value;
  return el;
}

export function askPassword(wrong: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Jelszó' });
    const finish = (result: string | null) => {
      overlay.remove();
      resolve(result);
    };
    const overlay = h(
      'div',
      { class: 'overlay dialog' },
      h(
        'div',
        { class: 'card stack dialog-card' },
        h('strong', {}, wrong ? 'Hibás jelszó, próbáld újra.' : 'Ez a PDF jelszóval védett.'),
        input,
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'grow', onclick: () => finish(null) }, 'Mégse'),
          h('button', { class: 'primary grow', onclick: () => finish(input.value) }, 'Megnyitás'),
        ),
      ),
    );
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(input.value);
    });
    document.body.append(overlay);
    input.focus();
  });
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}
```

- [ ] **Step 4: Create placeholder views**

`src/ui/photosView.ts`:
```ts
import { h } from './dom';

export function createPhotosView(): HTMLElement {
  return h('section', { class: 'empty' }, 'Fotók – hamarosan');
}
```

`src/ui/pdfView.ts`:
```ts
import { h } from './dom';

export function createPdfView(): HTMLElement {
  return h('section', { class: 'empty' }, 'PDF – hamarosan');
}
```

`src/ui/scanView.ts`:
```ts
import { h } from './dom';

export function createScanView(): HTMLElement {
  return h('section', { class: 'empty' }, 'Szkennelés – hamarosan');
}
```

- [ ] **Step 5: Create `src/main.ts`**

```ts
import './styles.css';
import { h } from './ui/dom';
import { createPdfView } from './ui/pdfView';
import { createPhotosView } from './ui/photosView';
import { createScanView } from './ui/scanView';

type TabId = 'photos' | 'pdf' | 'scan';

const TABS: { id: TabId; label: string; create: () => HTMLElement }[] = [
  { id: 'photos', label: '📷 Fotók', create: createPhotosView },
  { id: 'pdf', label: '📄 PDF', create: createPdfView },
  { id: 'scan', label: '🧾 Szkennelés', create: createScanView },
];

const app = document.getElementById('app');
if (!app) throw new Error('Hiányzik az #app elem.');

const views = new Map<TabId, HTMLElement>();
const main = h('main', { class: 'view' });
const nav = h('nav', { class: 'tabs' });

function show(id: TabId): void {
  let view = views.get(id);
  if (!view) {
    view = TABS.find((t) => t.id === id)!.create();
    views.set(id, view);
  }
  main.replaceChildren(view);
  for (const button of nav.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.tab === id);
  }
}

for (const tab of TABS) {
  nav.append(h('button', { 'data-tab': tab.id, onclick: () => show(tab.id) }, tab.label));
}

app.append(h('header', { class: 'topbar' }, h('h1', {}, 'Nyomtató')), main, nav);
show('photos');
```

- [ ] **Step 6: Typecheck and run**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npm run dev`, then open `http://localhost:5173/` in a browser.
Expected: the title "Nyomtató" is shown. Three bottom tabs switch between the placeholder texts, and the active tab is highlighted. Toggle the OS dark mode: colours switch.

- [ ] **Step 7: Commit**

```powershell
git add index.html src/styles.css src/ui/dom.ts src/main.ts src/ui/photosView.ts src/ui/pdfView.ts src/ui/scanView.ts
git commit -m "Alkalmazás váz: fülek, stílusok, segédfüggvények" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Print job model, PDF rendering and PDF export

**Files:**
- Create: `src/types/pdfjs.d.ts`, `src/pdf/render.ts`, `src/job.ts`, `src/output/pdfExport.ts`, `src/output/share.ts`
- Test: `tests/helpers/png.ts`, `tests/job.test.ts`, `tests/output/pdfExport.test.ts`, `tests/output/share.test.ts`

**Interfaces:**
- Consumes: `computeSlots`, `paginate`, `LAYOUTS`, `LayoutId`, `FitMode`, `PagePlan` (layout); `PAPERS`, `PaperId`, `mmToPt` (units); `computeDrawBox`, `toPdfDraw` (drawBox)
- Produces:
  - `src/pdf/render.ts`: `interface PdfPageInfo { widthPt: number; heightPt: number; rotate: number }`, `interface LoadedPdf { name: string; bytes: Uint8Array; doc: PDFDocumentProxy; pages: PdfPageInfo[] }`, `class PdfPasswordError extends Error { wrongPassword: boolean }`, `openPdf(name: string, bytes: Uint8Array, password?: string): Promise<LoadedPdf>`, `renderPdfPage(pdf: LoadedPdf, pageNumber: number, dpi: number): Promise<Blob>` (JPEG)
  - `src/job.ts`: `type ItemSource = { type: 'image'; blob: Blob; width: number; height: number } | { type: 'pdfPage'; pdf: LoadedPdf; pageNumber: number }`, `interface JobItem { id: string; source: ItemSource; fit: FitMode; copies: number }`, `interface PrintJob { title: string; paperId: PaperId; layoutId: LayoutId; borderless: boolean; items: JobItem[] }`, `interface ResolvedImage { url: string; blob: Blob }`, `PRINT_DPI = 200`, `itemSize(item: JobItem): { w: number; h: number }`, `planJob(job: PrintJob): PagePlan[]`, `newId(prefix: string): string`
  - `src/output/pdfExport.ts`: `buildPdf(job: PrintJob, plans: PagePlan[], rasters: ReadonlyMap<string, { blob: Blob }>): Promise<Uint8Array>`
  - `src/output/share.ts`: `type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'blocked'`, `pdfFileName(title: string, now?: Date): string`, `sharePdf(bytes: Uint8Array, fileName: string): Promise<ShareResult>`

- [ ] **Step 1: Add the pdf.js type shim and renderer**

`src/types/pdfjs.d.ts`:
```ts
declare module 'pdfjs-dist/legacy/build/pdf.mjs' {
  export * from 'pdfjs-dist';
}
```

`src/pdf/render.ts`:
```ts
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfPageInfo {
  widthPt: number;
  heightPt: number;
  rotate: number;
}

export interface LoadedPdf {
  name: string;
  /** original file bytes, kept intact for vector export */
  bytes: Uint8Array;
  doc: PDFDocumentProxy;
  pages: PdfPageInfo[];
}

export class PdfPasswordError extends Error {
  constructor(public readonly wrongPassword: boolean) {
    super(wrongPassword ? 'Hibás jelszó.' : 'Ez a PDF jelszóval védett.');
  }
}

const MAX_CANVAS_PIXELS = 16_000_000;

export async function openPdf(name: string, bytes: Uint8Array, password?: string): Promise<LoadedPdf> {
  let doc: PDFDocumentProxy;
  try {
    // pdf.js takes ownership of the buffer it receives, so give it a copy.
    doc = await pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === 'PasswordException') {
      throw new PdfPasswordError(err.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
    }
    throw new Error('Ezt a PDF-et nem sikerült megnyitni. Lehet, hogy sérült.');
  }
  const pages: PdfPageInfo[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    pages.push({ widthPt: viewport.width, heightPt: viewport.height, rotate: page.rotate });
  }
  return { name, bytes, doc, pages };
}

export async function renderPdfPage(pdf: LoadedPdf, pageNumber: number, dpi: number): Promise<Blob> {
  const page = await pdf.doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const maxScale = Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height));
  const viewport = page.getViewport({ scale: Math.min(dpi / 72, maxScale) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('A rajzolás nem támogatott ezen az eszközön.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('A PDF oldal képpé alakítása nem sikerült.'))), 'image/jpeg', 0.9),
  );
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();
  return blob;
}
```

- [ ] **Step 2: Write the test helper and failing tests**

`tests/helpers/png.ts`:
```ts
import { deflateSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Minimal RGBA PNG encoder for tests. */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const rowBytes = width * 4;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    Buffer.from(rgba.buffer, rgba.byteOffset + y * rowBytes, rowBytes).copy(raw, y * (rowBytes + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
  ]);
}

export function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Blob {
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) pixels.set([r, g, b, 255], i * 4);
  return new Blob([encodePng(width, height, pixels)], { type: 'image/png' });
}
```

`tests/job.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { itemSize, newId, planJob, type PrintJob } from '../src/job';
import type { LoadedPdf } from '../src/pdf/render';

const fakePdf = {
  name: 'x.pdf',
  bytes: new Uint8Array(),
  doc: null as never,
  pages: [{ widthPt: 842, heightPt: 595, rotate: 0 }],
} satisfies LoadedPdf;

describe('job', () => {
  it('reads item sizes from images and PDF pages', () => {
    expect(itemSize({ id: 'a', fit: 'fit', copies: 1, source: { type: 'image', blob: new Blob(), width: 30, height: 20 } })).toEqual({ w: 30, h: 20 });
    expect(itemSize({ id: 'b', fit: 'fit', copies: 1, source: { type: 'pdfPage', pdf: fakePdf, pageNumber: 1 } })).toEqual({ w: 842, h: 595 });
  });

  it('plans pages from the job settings', () => {
    const job: PrintJob = {
      title: 't', paperId: 'A4', layoutId: 'grid4', borderless: false,
      items: [{ id: 'a', fit: 'fill', copies: 5, source: { type: 'image', blob: new Blob(), width: 3, height: 2 } }],
    };
    const plans = planJob(job);
    expect(plans).toHaveLength(2);
    expect(plans[0].placements).toHaveLength(4);
    expect(plans[0].placements[0].rotate).toBe(true);
  });

  it('creates unique ids', () => {
    expect(newId('x')).not.toBe(newId('x'));
  });
});
```

`tests/output/pdfExport.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { planJob, type PrintJob } from '../../src/job';
import { buildPdf } from '../../src/output/pdfExport';
import type { LoadedPdf } from '../../src/pdf/render';
import { solidPng } from '../helpers/png';

function pdfSource(bytes: Uint8Array): LoadedPdf {
  return {
    name: 'forras.pdf',
    bytes,
    doc: null as never,
    pages: [
      { widthPt: 300, heightPt: 400, rotate: 0 },
      { widthPt: 300, heightPt: 400, rotate: 0 },
    ],
  };
}

function pdfJob(pdf: LoadedPdf, pages: number[]): PrintJob {
  return {
    title: 'teszt', paperId: 'A4', layoutId: 'grid2', borderless: false,
    items: pages.map((n) => ({ id: `p${n}`, fit: 'fit' as const, copies: 1, source: { type: 'pdfPage' as const, pdf, pageNumber: n } })),
  };
}

describe('buildPdf', () => {
  it('creates one A4 page per plan with image items', async () => {
    const job: PrintJob = {
      title: 'teszt', paperId: 'A4', layoutId: 'grid2', borderless: false,
      items: [{ id: 'a', fit: 'fill', copies: 3, source: { type: 'image', blob: solidPng(4, 2, [255, 0, 0]), width: 4, height: 2 } }],
    };
    const doc = await PDFDocument.load(await buildPdf(job, planJob(job), new Map()));
    expect(doc.getPageCount()).toBe(2);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(841.89, 1);
  });

  it('embeds pages of a readable source PDF as vectors', async () => {
    const src = await PDFDocument.create();
    src.addPage([300, 400]);
    src.addPage([300, 400]);
    const job = pdfJob(pdfSource(await src.save()), [1, 2]);
    const doc = await PDFDocument.load(await buildPdf(job, planJob(job), new Map()));
    expect(doc.getPageCount()).toBe(1);
  });

  it('falls back to the rendered image when the source PDF cannot be read', async () => {
    const job = pdfJob(pdfSource(new Uint8Array([1, 2, 3])), [1]);
    const rasters = new Map([['p1', { blob: solidPng(3, 4, [0, 0, 255]) }]]);
    const doc = await PDFDocument.load(await buildPdf(job, planJob(job), rasters));
    expect(doc.getPageCount()).toBe(1);
  });

  it('fails clearly when no rendered image is available', async () => {
    const job = pdfJob(pdfSource(new Uint8Array([1, 2, 3])), [1]);
    await expect(buildPdf(job, planJob(job), new Map())).rejects.toThrow('Hiányzó kép');
  });
});
```

`tests/output/share.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { pdfFileName } from '../../src/output/share';

describe('pdfFileName', () => {
  it('strips accents and unsafe characters and adds the date', () => {
    expect(pdfFileName('Fotók', new Date(2026, 11, 1))).toBe('fotok-2026-12-01.pdf');
    expect(pdfFileName('Számla (március) 2.', new Date(2026, 0, 5))).toBe('szamla-marcius-2-2026-01-05.pdf');
  });

  it('uses a default name when nothing usable is left', () => {
    expect(pdfFileName('***', new Date(2026, 11, 1))).toBe('nyomtatas-2026-12-01.pdf');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run tests/job.test.ts tests/output`
Expected: FAIL, modules `src/job`, `src/output/pdfExport`, `src/output/share` not found.

- [ ] **Step 4: Write the implementation**

`src/job.ts`:
```ts
import { LAYOUTS, computeSlots, paginate, type FitMode, type LayoutId, type PagePlan } from './core/layout';
import { PAPERS, type PaperId } from './core/units';
import type { LoadedPdf } from './pdf/render';

export const PRINT_DPI = 200;

export type ItemSource =
  | { type: 'image'; blob: Blob; width: number; height: number }
  | { type: 'pdfPage'; pdf: LoadedPdf; pageNumber: number };

export interface JobItem {
  id: string;
  source: ItemSource;
  fit: FitMode;
  copies: number;
}

export interface PrintJob {
  /** used for the PDF file name */
  title: string;
  paperId: PaperId;
  layoutId: LayoutId;
  borderless: boolean;
  items: JobItem[];
}

export interface ResolvedImage {
  url: string;
  blob: Blob;
}

export function itemSize(item: JobItem): { w: number; h: number } {
  const s = item.source;
  if (s.type === 'image') return { w: s.width, h: s.height };
  const page = s.pdf.pages[s.pageNumber - 1];
  return { w: page.widthPt, h: page.heightPt };
}

export function planJob(job: PrintJob): PagePlan[] {
  const slots = computeSlots(PAPERS[job.paperId], LAYOUTS[job.layoutId], job.borderless);
  return paginate(
    job.items.map((item) => {
      const size = itemSize(item);
      return { id: item.id, aspect: size.w / size.h, copies: item.copies };
    }),
    slots,
  );
}

let counter = 0;

export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
```

`src/output/pdfExport.ts`:
```ts
import {
  PDFDocument, PDFImage, clip, degrees, endPath, popGraphicsState, pushGraphicsState, rectangle,
  type PDFEmbeddedPage,
} from 'pdf-lib';
import { computeDrawBox, toPdfDraw } from '../core/drawBox';
import type { PagePlan } from '../core/layout';
import { PAPERS, mmToPt } from '../core/units';
import { itemSize, type JobItem, type PrintJob } from '../job';
import type { LoadedPdf } from '../pdf/render';

type Embedded = PDFImage | PDFEmbeddedPage;

async function embedBlob(out: PDFDocument, blob: Blob): Promise<PDFImage> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return blob.type === 'image/png' ? out.embedPng(bytes) : out.embedJpg(bytes);
}

/**
 * Builds the printable PDF. PDF pages are embedded as vectors when the source can be read
 * by pdf-lib (not encrypted, not rotated). Otherwise the already rendered raster from
 * `rasters` (keyed by item id) is used.
 */
export async function buildPdf(
  job: PrintJob,
  plans: PagePlan[],
  rasters: ReadonlyMap<string, { blob: Blob }>,
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.setTitle(job.title);
  out.setCreator('Nyomtató');
  out.setProducer('Nyomtató');
  const paper = PAPERS[job.paperId];
  const items = new Map(job.items.map((i) => [i.id, i]));
  const embedded = new Map<string, Embedded>();
  const sources = new Map<LoadedPdf, PDFDocument | null>();

  async function embedItem(item: JobItem): Promise<Embedded> {
    const cached = embedded.get(item.id);
    if (cached) return cached;
    let result: Embedded | null = null;
    const s = item.source;
    if (s.type === 'image') {
      result = await embedBlob(out, s.blob);
    } else {
      let src = sources.get(s.pdf);
      if (src === undefined) {
        try {
          src = await PDFDocument.load(s.pdf.bytes);
        } catch {
          src = null;
        }
        sources.set(s.pdf, src);
      }
      if (src && s.pdf.pages[s.pageNumber - 1].rotate % 360 === 0) {
        try {
          result = await out.embedPage(src.getPage(s.pageNumber - 1));
        } catch {
          result = null;
        }
      }
      if (!result) {
        const raster = rasters.get(item.id);
        if (!raster) throw new Error('Hiányzó kép a PDF készítéséhez.');
        result = await embedBlob(out, raster.blob);
      }
    }
    embedded.set(item.id, result);
    return result;
  }

  for (const plan of plans) {
    const page = out.addPage([mmToPt(paper.widthMm), mmToPt(paper.heightMm)]);
    for (const placement of plan.placements) {
      const item = items.get(placement.itemId);
      if (!item) continue;
      const obj = await embedItem(item);
      const size = itemSize(item);
      const box = computeDrawBox(placement.slot, size.w, size.h, item.fit, placement.rotate);
      const d = toPdfDraw(box, paper.heightMm);
      const s = placement.slot;
      page.pushOperators(
        pushGraphicsState(),
        rectangle(mmToPt(s.x), mmToPt(paper.heightMm - s.y - s.h), mmToPt(s.w), mmToPt(s.h)),
        clip(),
        endPath(),
      );
      const options = { x: d.x, y: d.y, width: d.width, height: d.height, rotate: degrees(d.rotateDeg) };
      if (obj instanceof PDFImage) page.drawImage(obj, options);
      else page.drawPage(obj, options);
      page.pushOperators(popGraphicsState());
    }
  }
  return out.save();
}
```

`src/output/share.ts`:
```ts
export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'blocked';

export function pdfFileName(title: string, now: Date = new Date()): string {
  const safe =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'nyomtatas';
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `${safe}-${date}.pdf`;
}

/**
 * Opens the system share sheet (which offers "Print") or downloads the file when sharing
 * files is not supported. Returns 'blocked' when the browser refused because the tap that
 * started it has expired; the caller then asks the user to tap again.
 */
export async function sharePdf(bytes: Uint8Array, fileName: string): Promise<ShareResult> {
  const file = new File([bytes], fileName, { type: 'application/pdf' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === 'AbortError') return 'cancelled';
      if (name === 'NotAllowedError') return 'blocked';
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/job.test.ts tests/output`
Expected: PASS.

- [ ] **Step 6: Full suite and typecheck**

Run: `npm test` then `npx tsc --noEmit`
Expected: all PASS, no type errors.

- [ ] **Step 7: Commit**

```powershell
git add src/types/pdfjs.d.ts src/pdf/render.ts src/job.ts src/output/pdfExport.ts src/output/share.ts tests/helpers/png.ts tests/job.test.ts tests/output
git commit -m "Nyomtatási feladat, PDF megnyitás és PDF készítés" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Photos screen with preview and printing

**Files:**
- Create: `src/image/load.ts`, `src/resolve.ts`, `src/output/printDom.ts`, `src/ui/preview.ts`
- Replace: `src/ui/photosView.ts` (overwrite the placeholder completely)

**Interfaces:**
- Consumes: everything from Tasks 1–9
- Produces:
  - `src/image/load.ts`: `interface LoadedImage { blob: Blob; width: number; height: number }`, `blobToImage(blob: Blob): Promise<HTMLImageElement>`, `canvasToJpeg(canvas: HTMLCanvasElement, quality?: number): Promise<Blob>`, `loadImageFile(file: Blob, maxDim: number): Promise<LoadedImage>`, `blobToPixels(blob: Blob): Promise<PixelImage>`, `pixelsToJpeg(px: PixelImage, quality?: number): Promise<Blob>`
  - `src/resolve.ts`: `resolveImages(job: PrintJob, dpi: number, onProgress?: (done: number, total: number) => void): Promise<Map<string, ResolvedImage>>`, `releaseImages(map: Map<string, ResolvedImage>): void`
  - `src/output/printDom.ts`: `buildSheet(job: PrintJob, plan: PagePlan, images: ReadonlyMap<string, ResolvedImage>): HTMLElement`, `preparePrint(job: PrintJob, plans: PagePlan[], images: ReadonlyMap<string, ResolvedImage>): void`, `clearPrint(): void`
  - `src/ui/preview.ts`: `openPreview(job: PrintJob): Promise<void>`

- [ ] **Step 1: Create `src/image/load.ts`**

```ts
import type { PixelImage } from './pixels';

export interface LoadedImage {
  /** always JPEG */
  blob: Blob;
  width: number;
  height: number;
}

export async function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('A kép mentése nem sikerült.'))), 'image/jpeg', quality),
  );
}

function context(canvas: HTMLCanvasElement, readBack = false): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', readBack ? { willReadFrequently: true } : undefined);
  if (!ctx) throw new Error('A rajzolás nem támogatott ezen az eszközön.');
  return ctx;
}

/** Decodes a photo (EXIF rotation applied by the browser), shrinks it to maxDim and re-encodes as JPEG. */
export async function loadImageFile(file: Blob, maxDim: number): Promise<LoadedImage> {
  let img: HTMLImageElement;
  try {
    img = await blobToImage(file);
  } catch {
    throw new Error('Ezt a képet nem sikerült megnyitni. (A HEIC formátumot Androidon nem lehet használni.)');
  }
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = context(canvas);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await canvasToJpeg(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return { blob, width, height };
}

export async function blobToPixels(blob: Blob): Promise<PixelImage> {
  const img = await blobToImage(blob);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = context(canvas, true);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = 0;
  canvas.height = 0;
  return { data: data.data, width: data.width, height: data.height };
}

export async function pixelsToJpeg(px: PixelImage, quality = 0.92): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = px.width;
  canvas.height = px.height;
  context(canvas).putImageData(new ImageData(px.data, px.width, px.height), 0, 0);
  const blob = await canvasToJpeg(canvas, quality);
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}
```

- [ ] **Step 2: Create `src/resolve.ts`**

```ts
import type { PrintJob, ResolvedImage } from './job';
import { renderPdfPage } from './pdf/render';

/** Produces one image per job item: photos as they are, PDF pages rendered at `dpi`. */
export async function resolveImages(
  job: PrintJob,
  dpi: number,
  onProgress?: (done: number, total: number) => void,
): Promise<Map<string, ResolvedImage>> {
  const map = new Map<string, ResolvedImage>();
  try {
    for (let i = 0; i < job.items.length; i++) {
      const item = job.items[i];
      const s = item.source;
      const blob = s.type === 'image' ? s.blob : await renderPdfPage(s.pdf, s.pageNumber, dpi);
      map.set(item.id, { blob, url: URL.createObjectURL(blob) });
      onProgress?.(i + 1, job.items.length);
    }
  } catch (e) {
    releaseImages(map);
    throw e;
  }
  return map;
}

export function releaseImages(map: Map<string, ResolvedImage>): void {
  for (const image of map.values()) URL.revokeObjectURL(image.url);
  map.clear();
}
```

- [ ] **Step 3: Create `src/output/printDom.ts`**

```ts
import { computeDrawBox, toCssDraw } from '../core/drawBox';
import type { PagePlan } from '../core/layout';
import { PAPERS } from '../core/units';
import { itemSize, type PrintJob, type ResolvedImage } from '../job';
import { h } from '../ui/dom';

const mm = (v: number) => `${v}mm`;

export function buildSheet(job: PrintJob, plan: PagePlan, images: ReadonlyMap<string, ResolvedImage>): HTMLElement {
  const paper = PAPERS[job.paperId];
  const sheet = h('div', { class: 'sheet' });
  sheet.style.width = mm(paper.widthMm);
  sheet.style.height = mm(paper.heightMm);
  const items = new Map(job.items.map((i) => [i.id, i]));
  for (const placement of plan.placements) {
    const item = items.get(placement.itemId);
    const image = images.get(placement.itemId);
    if (!item || !image) continue;
    const size = itemSize(item);
    const css = toCssDraw(computeDrawBox(placement.slot, size.w, size.h, item.fit, placement.rotate));
    const { x, y, w, h: height } = placement.slot;
    const slot = h('div', { class: 'slot' });
    Object.assign(slot.style, { left: mm(x), top: mm(y), width: mm(w), height: mm(height) });
    const img = h('img', { src: image.url, alt: '' });
    Object.assign(img.style, {
      left: mm(css.left - x),
      top: mm(css.top - y),
      width: mm(css.width),
      height: mm(css.height),
      transform: css.transform,
    });
    slot.append(img);
    sheet.append(slot);
  }
  return sheet;
}

let pageStyle: HTMLStyleElement | null = null;

/** Fills the hidden #print-root so that a later window.print() prints exactly these sheets. */
export function preparePrint(job: PrintJob, plans: PagePlan[], images: ReadonlyMap<string, ResolvedImage>): void {
  clearPrint();
  const root = document.getElementById('print-root');
  if (!root) throw new Error('Hiányzik a nyomtatási terület.');
  const paper = PAPERS[job.paperId];
  root.replaceChildren(
    ...plans.map((plan) => {
      const sheet = buildSheet(job, plan, images);
      // Slightly shorter than the paper so rounding never spills onto an extra blank page.
      sheet.style.height = mm(paper.heightMm - 0.5);
      return sheet;
    }),
  );
  pageStyle = h('style', {}, `@page { size: ${paper.widthMm}mm ${paper.heightMm}mm; margin: 0; }`);
  document.head.append(pageStyle);
}

export function clearPrint(): void {
  document.getElementById('print-root')?.replaceChildren();
  pageStyle?.remove();
  pageStyle = null;
}
```

- [ ] **Step 4: Create `src/ui/preview.ts`**

```ts
import { PAPERS, type PaperSize } from '../core/units';
import { PRINT_DPI, planJob, type PrintJob, type ResolvedImage } from '../job';
import { buildPdf } from '../output/pdfExport';
import { buildSheet, clearPrint, preparePrint } from '../output/printDom';
import { pdfFileName, sharePdf } from '../output/share';
import { releaseImages, resolveImages } from '../resolve';
import { errorMessage, h, isStandalone, toast } from './dom';

const CSS_PX_PER_MM = 96 / 25.4;
const SHARE_LABEL = '📤 PDF / Megosztás';

function scaledSheet(sheet: HTMLElement, paper: PaperSize): HTMLElement {
  const wrap = h('div', { class: 'sheet-wrap' }, sheet);
  wrap.style.aspectRatio = `${paper.widthMm} / ${paper.heightMm}`;
  const fit = () => {
    sheet.style.transform = `scale(${wrap.clientWidth / (paper.widthMm * CSS_PX_PER_MM)})`;
  };
  new ResizeObserver(fit).observe(wrap);
  return wrap;
}

export async function openPreview(job: PrintJob): Promise<void> {
  const plans = planJob(job);
  if (plans.length === 0) {
    toast('Ez az elrendezés nem fér rá a kiválasztott papírra.', 'error');
    return;
  }
  const paper = PAPERS[job.paperId];
  const status = h('p', { class: 'muted' }, 'Lapok előkészítése…');
  const body = h('div', { class: 'overlay-body' }, status);
  const printBtn = h('button', { class: 'primary', disabled: true }, '🖨️ Nyomtatás');
  const shareBtn = h('button', { disabled: true }, SHARE_LABEL);
  const closeBtn = h('button', { class: 'ghost' }, '✕ Vissza');
  const overlay = h(
    'div',
    { class: 'overlay' },
    h('div', { class: 'overlay-bar' }, closeBtn, h('span', { class: 'grow' }, `Előnézet – ${plans.length} lap`)),
    body,
    isStandalone()
      ? h('p', { class: 'tip' }, 'Ha a Nyomtatás gomb nem nyit ablakot, koppints a „PDF / Megosztás” gombra, és ott válaszd a Nyomtatást.')
      : null,
    h('div', { class: 'overlay-actions' }, shareBtn, printBtn),
  );
  document.body.append(overlay);

  let images: Map<string, ResolvedImage> | null = null;
  let closed = false;
  closeBtn.addEventListener('click', () => {
    closed = true;
    clearPrint();
    if (images) releaseImages(images);
    overlay.remove();
  });

  try {
    images = await resolveImages(job, PRINT_DPI, (done, total) => {
      status.textContent = `Lapok előkészítése… ${done}/${total}`;
    });
  } catch (e) {
    toast(errorMessage(e), 'error');
    closeBtn.click();
    return;
  }
  if (closed) {
    releaseImages(images);
    return;
  }

  const ready = images;
  body.replaceChildren(...plans.map((plan) => scaledSheet(buildSheet(job, plan, ready), paper)));
  preparePrint(job, plans, ready);
  printBtn.disabled = false;
  shareBtn.disabled = false;

  // window.print() runs synchronously inside the tap so that Safari treats it as user-initiated.
  printBtn.addEventListener('click', () => window.print());

  let pdfBytes: Uint8Array | null = null;
  shareBtn.addEventListener('click', async () => {
    shareBtn.disabled = true;
    try {
      if (!pdfBytes) {
        shareBtn.textContent = 'PDF készítése…';
        pdfBytes = await buildPdf(job, plans, ready);
      }
      const result = await sharePdf(pdfBytes, pdfFileName(job.title));
      if (result === 'blocked') toast('A PDF elkészült. Koppints még egyszer a megosztáshoz.');
      else if (result === 'downloaded') toast('A PDF letöltve.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      shareBtn.disabled = false;
      shareBtn.textContent = SHARE_LABEL;
    }
  });
}
```

- [ ] **Step 5: Replace `src/ui/photosView.ts`**

```ts
import { LAYOUTS, computeSlots, type FitMode, type LayoutId } from '../core/layout';
import { PAPERS, type PaperId } from '../core/units';
import { loadImageFile, type LoadedImage } from '../image/load';
import { newId, planJob, type PrintJob } from '../job';
import { loadSettings, saveSettings } from '../settings';
import { errorMessage, h, pickFiles, select, toast } from './dom';
import { openPreview } from './preview';

interface PhotoEntry {
  id: string;
  image: LoadedImage;
  url: string;
  fit: FitMode;
  copies: number;
}

const MAX_PHOTO_DIM = 3500;
const ADD_LABEL = '＋ Fotók hozzáadása';

export function createPhotosView(): HTMLElement {
  const settings = loadSettings();
  let paperId: PaperId = settings.paperId;
  let layoutId: LayoutId = settings.layoutId;
  let borderless = settings.borderless;
  const photos: PhotoEntry[] = [];

  const addBtn = h('button', { class: 'primary' }, ADD_LABEL);
  const optionsBox = h('div', { class: 'card stack' });
  const list = h('div', { class: 'stack' });
  const previewBtn = h('button', { class: 'primary' }, 'Előnézet és nyomtatás');
  const root = h('section', { class: 'stack' }, addBtn, optionsBox, list, h('div', { class: 'bottom-action' }, previewBtn));

  addBtn.addEventListener('click', () => void addPhotos());
  previewBtn.addEventListener('click', () => void showPreview());

  const slotCount = (p: PaperId, l: LayoutId, b: boolean) => computeSlots(PAPERS[p], LAYOUTS[l], b).length;

  function persist() {
    saveSettings({ paperId, layoutId, borderless });
  }

  function ensureLayoutFits() {
    if (slotCount(paperId, layoutId, borderless) === 0) layoutId = 'grid1';
  }

  function currentJob(): PrintJob {
    return {
      title: 'fotok',
      paperId,
      layoutId,
      borderless,
      items: photos.map((p) => ({
        id: p.id,
        source: { type: 'image', blob: p.image.blob, width: p.image.width, height: p.image.height },
        fit: p.fit,
        copies: p.copies,
      })),
    };
  }

  function renderOptions() {
    const paperSelect = select(
      Object.values(PAPERS).map((p) => ({ value: p.id, label: p.label })),
      paperId,
      (v) => {
        paperId = v;
        ensureLayoutFits();
        persist();
        render();
      },
    );
    const layoutSelect = select(
      Object.values(LAYOUTS).map((l) => ({ value: l.id, label: l.label, disabled: slotCount(paperId, l.id, borderless) === 0 })),
      layoutId,
      (v) => {
        layoutId = v;
        if (v === 'id35x45') {
          const n = slotCount(paperId, v, borderless);
          for (const p of photos) p.copies = n;
        }
        persist();
        render();
      },
    );
    const borderlessBox = h('input', {
      type: 'checkbox',
      checked: borderless,
      onchange: () => {
        borderless = borderlessBox.checked;
        ensureLayoutFits();
        persist();
        render();
      },
    });
    const n = slotCount(paperId, layoutId, borderless);
    optionsBox.replaceChildren(
      h('label', { class: 'field' }, 'Papír', paperSelect),
      h('label', { class: 'field' }, 'Elrendezés', layoutSelect),
      h('label', { class: 'check' }, borderlessBox, 'Szegély nélkül'),
      h(
        'p',
        { class: 'muted' },
        borderless
          ? `Egy lapra ${n} kép fér. A szegély nélküli nyomtatást nem minden nyomtató támogatja.`
          : `Egy lapra ${n} kép fér.`,
      ),
    );
  }

  function renderList() {
    if (photos.length === 0) {
      list.replaceChildren(h('div', { class: 'empty' }, 'Még nincs kiválasztott fotó. Koppints a „Fotók hozzáadása” gombra.'));
      return;
    }
    list.replaceChildren(
      ...photos.map((p, index) =>
        h(
          'div',
          { class: 'card item-row' },
          h('img', { class: 'thumb', src: p.url, alt: `${index + 1}. fotó` }),
          h(
            'div',
            { class: 'stack grow' },
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'small', onclick: () => { p.fit = p.fit === 'fill' ? 'fit' : 'fill'; render(); } },
                p.fit === 'fill' ? 'Kitöltés' : 'Teljes kép'),
              h(
                'div',
                { class: 'stepper' },
                h('button', { class: 'small', 'aria-label': 'Kevesebb', disabled: p.copies <= 1, onclick: () => { p.copies -= 1; render(); } }, '−'),
                h('span', {}, String(p.copies)),
                h('button', { class: 'small', 'aria-label': 'Több', onclick: () => { p.copies += 1; render(); } }, '+'),
                h('span', { class: 'muted' }, 'db'),
              ),
            ),
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'small danger', onclick: () => removePhoto(p) }, '🗑️ Törlés'),
            ),
          ),
        ),
      ),
    );
  }

  function renderAction() {
    if (photos.length === 0) {
      previewBtn.disabled = true;
      previewBtn.textContent = 'Előnézet és nyomtatás';
      return;
    }
    previewBtn.disabled = false;
    previewBtn.textContent = `Előnézet és nyomtatás (${planJob(currentJob()).length} lap)`;
  }

  function render() {
    renderOptions();
    renderList();
    renderAction();
  }

  function removePhoto(p: PhotoEntry) {
    URL.revokeObjectURL(p.url);
    photos.splice(photos.indexOf(p), 1);
    render();
  }

  async function addPhotos() {
    const files = await pickFiles('image/*', { multiple: true });
    if (files.length === 0) return;
    addBtn.disabled = true;
    const copies = layoutId === 'id35x45' ? slotCount(paperId, layoutId, borderless) : 1;
    let failed = 0;
    for (let i = 0; i < files.length; i++) {
      addBtn.textContent = `Képek betöltése… ${i + 1}/${files.length}`;
      try {
        const image = await loadImageFile(files[i], MAX_PHOTO_DIM);
        photos.push({ id: newId('foto'), image, url: URL.createObjectURL(image.blob), fit: 'fill', copies });
      } catch {
        failed += 1;
      }
    }
    addBtn.disabled = false;
    addBtn.textContent = ADD_LABEL;
    if (failed > 0) toast(`${failed} képet nem sikerült megnyitni. A HEIC formátumot Androidon nem lehet használni.`, 'error');
    render();
  }

  async function showPreview() {
    try {
      await openPreview(currentJob());
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  render();
  return root;
}
```

- [ ] **Step 6: Typecheck and tests**

Run: `npx tsc --noEmit` then `npm test`
Expected: no type errors, all tests PASS.

- [ ] **Step 7: Manual check in the browser**

Run: `npm run dev` and open `http://localhost:5173/`.
Check:
1. Add 3 photos: the thumbnails appear and the button shows "Előnézet és nyomtatás (3 lap)".
2. Choose "4 kép egy lapon": the button shows "(1 lap)".
3. Choose "Igazolványkép": the copies become 30 and the hint says "Egy lapra 30 kép fér."
4. Choose paper "10×15 cm fotópapír": the "10×15 cm-es képek" option is disabled until "Szegély nélkül" is ticked.
5. Open the preview: the sheets show the photos where expected, and portrait photos in landscape slots are turned.
6. Press "Nyomtatás": the browser print dialog shows exactly the previewed sheets, one per page, with no extra blank page.
7. Press "PDF / Megosztás": a PDF is shared or downloaded. Open it and check that it matches the preview.

- [ ] **Step 8: Commit**

```powershell
git add src/image/load.ts src/resolve.ts src/output/printDom.ts src/ui/preview.ts src/ui/photosView.ts
git commit -m "Fotók képernyő, előnézet és nyomtatás" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Photo crop and rotate editor

**Files:**
- Create: `src/image/transform.ts`, `src/ui/cropEditor.ts`
- Modify: `src/ui/photosView.ts` (import, edit handler, edit button)
- Test: `tests/image/transform.test.ts`

**Interfaces:**
- Consumes: `LoadedImage`, `blobToImage`, `canvasToJpeg` (load.ts); `Rect` (layout)
- Produces:
  - `src/image/transform.ts`: `type Rotation = 0 | 90 | 180 | 270`, `rotatedSize(w: number, h: number, rotation: Rotation): { w: number; h: number }`, `drawRotated(ctx: CanvasRenderingContext2D, img: CanvasImageSource, srcW: number, srcH: number, rotation: Rotation, scale: number): void`, `bakeRotateCrop(src: LoadedImage, rotation: Rotation, crop: Rect): Promise<LoadedImage>` (`crop` is normalised 0..1 in the rotated image)
  - `src/ui/cropEditor.ts`: `openCropEditor(image: LoadedImage): Promise<LoadedImage | null>` (returns the same object when nothing changed, `null` when cancelled)

- [ ] **Step 1: Write the failing test**

`tests/image/transform.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { rotatedSize } from '../../src/image/transform';

describe('rotatedSize', () => {
  it('swaps sides for quarter turns only', () => {
    expect(rotatedSize(40, 30, 0)).toEqual({ w: 40, h: 30 });
    expect(rotatedSize(40, 30, 90)).toEqual({ w: 30, h: 40 });
    expect(rotatedSize(40, 30, 180)).toEqual({ w: 40, h: 30 });
    expect(rotatedSize(40, 30, 270)).toEqual({ w: 30, h: 40 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/image/transform.test.ts`
Expected: FAIL, cannot resolve `../../src/image/transform`.

- [ ] **Step 3: Create `src/image/transform.ts`**

```ts
import type { Rect } from '../core/layout';
import { blobToImage, canvasToJpeg, type LoadedImage } from './load';

export type Rotation = 0 | 90 | 180 | 270;

export function rotatedSize(w: number, h: number, rotation: Rotation): { w: number; h: number } {
  return rotation % 180 === 0 ? { w, h } : { w: h, h: w };
}

/** Draws `img` turned clockwise by `rotation` so that it fills the rotated size × scale. */
export function drawRotated(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  srcW: number,
  srcH: number,
  rotation: Rotation,
  scale: number,
): void {
  const r = rotatedSize(srcW, srcH, rotation);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(r.w / 2, r.h / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
}

export async function bakeRotateCrop(src: LoadedImage, rotation: Rotation, crop: Rect): Promise<LoadedImage> {
  const img = await blobToImage(src.blob);
  const r = rotatedSize(src.width, src.height, rotation);
  const cx = Math.round(crop.x * r.w);
  const cy = Math.round(crop.y * r.h);
  const width = Math.max(1, Math.round(crop.w * r.w));
  const height = Math.max(1, Math.round(crop.h * r.h));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('A rajzolás nem támogatott ezen az eszközön.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(-cx, -cy);
  drawRotated(ctx, img, src.width, src.height, rotation, 1);
  const blob = await canvasToJpeg(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return { blob, width, height };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/image/transform.test.ts`
Expected: PASS.

- [ ] **Step 5: Create `src/ui/cropEditor.ts`**

```ts
import type { Rect } from '../core/layout';
import { blobToImage, type LoadedImage } from '../image/load';
import { bakeRotateCrop, drawRotated, rotatedSize, type Rotation } from '../image/transform';
import { errorMessage, h, toast } from './dom';

const MIN_CROP = 0.05;
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
const PREVIEW_MAX_PX = 1600;

export function openCropEditor(image: LoadedImage): Promise<LoadedImage | null> {
  return new Promise((resolve) => {
    let rotation: Rotation = 0;
    let crop: Rect = { ...FULL };
    let source: HTMLImageElement | null = null;

    const canvas = h('canvas', { class: 'base' });
    const box = h('div', { class: 'crop-box' });
    const handles = [0, 1, 2, 3].map(() => h('div', { class: 'handle' }));
    const stage = h('div', { class: 'editor-stage crop-stage' }, canvas, box, ...handles);
    const doneBtn = h('button', { class: 'primary' }, 'Kész');
    const overlay = h(
      'div',
      { class: 'overlay' },
      h('div', { class: 'overlay-bar' },
        h('button', { class: 'ghost', onclick: () => finish(null) }, '✕ Mégse'),
        h('span', { class: 'grow' }, 'Vágás és forgatás')),
      h('div', { class: 'overlay-body' }, stage),
      h('div', { class: 'overlay-actions' },
        h('button', { 'aria-label': 'Forgatás balra', onclick: () => rotate(270) }, '⟲'),
        h('button', { 'aria-label': 'Forgatás jobbra', onclick: () => rotate(90) }, '⟳'),
        h('button', { onclick: () => { crop = { ...FULL }; update(); } }, 'Teljes kép'),
        doneBtn),
    );
    const observer = new ResizeObserver(() => update());

    function finish(result: LoadedImage | null) {
      observer.disconnect();
      overlay.remove();
      resolve(result);
    }

    function rotate(delta: 90 | 270) {
      rotation = ((rotation + delta) % 360) as Rotation;
      crop = { ...FULL };
      void drawBase();
    }

    async function drawBase() {
      source ??= await blobToImage(image.blob);
      const r = rotatedSize(image.width, image.height, rotation);
      const scale = Math.min(1, PREVIEW_MAX_PX / Math.max(r.w, r.h));
      canvas.width = Math.round(r.w * scale);
      canvas.height = Math.round(r.h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawRotated(ctx, source, image.width, image.height, rotation, scale);
      stage.style.width = `min(100%, calc((100dvh - 190px) * ${r.w / r.h}))`;
      update();
    }

    function update() {
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      Object.assign(box.style, {
        left: `${crop.x * W}px`,
        top: `${crop.y * H}px`,
        width: `${crop.w * W}px`,
        height: `${crop.h * H}px`,
      });
      const corners = [
        [crop.x, crop.y],
        [crop.x + crop.w, crop.y],
        [crop.x + crop.w, crop.y + crop.h],
        [crop.x, crop.y + crop.h],
      ];
      handles.forEach((el, i) => {
        el.style.left = `${corners[i][0] * W}px`;
        el.style.top = `${corners[i][1] * H}px`;
      });
    }

    function dragTo(i: number, e: PointerEvent) {
      const rect = stage.getBoundingClientRect();
      const px = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      const py = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
      let left = crop.x;
      let top = crop.y;
      let right = crop.x + crop.w;
      let bottom = crop.y + crop.h;
      if (i === 0 || i === 3) left = Math.min(px, right - MIN_CROP);
      else right = Math.max(px, left + MIN_CROP);
      if (i === 0 || i === 1) top = Math.min(py, bottom - MIN_CROP);
      else bottom = Math.max(py, top + MIN_CROP);
      crop = { x: left, y: top, w: right - left, h: bottom - top };
      update();
    }

    handles.forEach((el, i) => {
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      el.addEventListener('pointermove', (e) => {
        if (el.hasPointerCapture(e.pointerId)) dragTo(i, e);
      });
    });

    doneBtn.addEventListener('click', async () => {
      const untouched = rotation === 0 && crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
      if (untouched) {
        finish(image);
        return;
      }
      doneBtn.disabled = true;
      doneBtn.textContent = 'Mentés…';
      try {
        finish(await bakeRotateCrop(image, rotation, crop));
      } catch (e) {
        doneBtn.disabled = false;
        doneBtn.textContent = 'Kész';
        toast(errorMessage(e), 'error');
      }
    });

    document.body.append(overlay);
    observer.observe(stage);
    void drawBase();
  });
}
```

- [ ] **Step 6: Wire the editor into `src/ui/photosView.ts`**

Add the import after the `./dom` import line:
```ts
import { openCropEditor } from './cropEditor';
```

Replace this block inside `renderList()`:
```ts
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'small danger', onclick: () => removePhoto(p) }, '🗑️ Törlés'),
            ),
```
with:
```ts
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'small', onclick: () => void editPhoto(p) }, '✂️ Vágás, forgatás'),
              h('button', { class: 'small danger', onclick: () => removePhoto(p) }, '🗑️ Törlés'),
            ),
```

Add this function directly after `removePhoto`:
```ts
  async function editPhoto(p: PhotoEntry) {
    const edited = await openCropEditor(p.image);
    if (!edited || edited === p.image) return;
    URL.revokeObjectURL(p.url);
    p.image = edited;
    p.url = URL.createObjectURL(edited.blob);
    render();
  }
```

- [ ] **Step 7: Typecheck, tests, manual check**

Run: `npx tsc --noEmit` then `npm test`
Expected: no type errors, all PASS.

Manual (`npm run dev`):
1. Add a photo and press "✂️ Vágás, forgatás". The editor shows the photo with a white crop frame and four handles.
2. Drag the corners: the area outside the frame darkens, and the frame cannot shrink below 5%.
3. Rotate right: the image turns clockwise and the frame resets.
4. Press "Kész": the thumbnail shows the cropped and rotated photo, and the preview uses it.
5. "Mégse" leaves the photo unchanged.
6. In the mobile viewport (375×812) the handles can be dragged with touch emulation.

- [ ] **Step 8: Commit**

```powershell
git add src/image/transform.ts src/ui/cropEditor.ts src/ui/photosView.ts tests/image/transform.test.ts
git commit -m "Fotó vágás és forgatás" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: PDF screen

**Files:**
- Replace: `src/ui/pdfView.ts` (overwrite the placeholder completely)

**Interfaces:**
- Consumes: `openPdf`, `renderPdfPage`, `PdfPasswordError`, `LoadedPdf` (render.ts); `parsePageRange`, `formatPageRange`; `loadSettings`, `saveSettings`; `openPreview`; `h`, `pickFiles`, `toast`, `errorMessage`, `askPassword`, `select`
- Produces: `createPdfView(): HTMLElement`

- [ ] **Step 1: Replace `src/ui/pdfView.ts`**

```ts
import type { LayoutId } from '../core/layout';
import { formatPageRange, parsePageRange } from '../core/pageRange';
import type { PrintJob } from '../job';
import { PdfPasswordError, openPdf, renderPdfPage, type LoadedPdf } from '../pdf/render';
import { loadSettings, saveSettings } from '../settings';
import { askPassword, errorMessage, h, pickFiles, select, toast } from './dom';
import { openPreview } from './preview';

const PER_PAGE_LAYOUT: Record<1 | 2 | 4, LayoutId> = { 1: 'grid1', 2: 'grid2', 4: 'grid4' };
const THUMB_WIDTH_PX = 160;

export function createPdfView(): HTMLElement {
  let perPage = loadSettings().pdfPerPage;
  let pdf: LoadedPdf | null = null;
  let selected = new Set<number>();
  let generation = 0;
  const thumbUrls: string[] = [];
  const thumbButtons: HTMLButtonElement[] = [];

  const openBtn = h('button', { class: 'primary' }, '📂 PDF megnyitása');
  const empty = h('div', { class: 'empty' }, 'Nyisd meg a nyomtatandó PDF-et. Az oldalakat utána egyenként is kiválaszthatod.');
  const info = h('div', { class: 'card stack' });
  const grid = h('div', { class: 'page-grid' });
  const rangeInput = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'pl. 1-3, 5' });
  const rangeError = h('p', { class: 'muted error-text' });
  const previewBtn = h('button', { class: 'primary', disabled: true }, 'Előnézet és nyomtatás');
  const root = h('section', { class: 'stack' }, openBtn, empty, info, grid, h('div', { class: 'bottom-action' }, previewBtn));
  info.hidden = true;

  openBtn.addEventListener('click', () => void openFile());
  previewBtn.addEventListener('click', () => void showPreview());
  rangeInput.addEventListener('change', () => applyRange());

  async function openFile() {
    const [file] = await pickFiles('application/pdf,.pdf');
    if (!file) return;
    openBtn.disabled = true;
    openBtn.textContent = 'PDF megnyitása…';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let password: string | undefined;
      for (;;) {
        try {
          setPdf(await openPdf(file.name, bytes, password));
          break;
        } catch (e) {
          if (!(e instanceof PdfPasswordError)) throw e;
          const answer = await askPassword(e.wrongPassword);
          if (answer === null) break;
          password = answer;
        }
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      openBtn.disabled = false;
      openBtn.textContent = pdf ? '📂 Másik PDF megnyitása' : '📂 PDF megnyitása';
    }
  }

  function setPdf(next: LoadedPdf) {
    generation += 1;
    for (const url of thumbUrls) URL.revokeObjectURL(url);
    thumbUrls.length = 0;
    void pdf?.doc.destroy();
    pdf = next;
    selected = new Set(next.pages.map((_, i) => i + 1));
    empty.hidden = true;
    renderInfo();
    renderGrid();
    syncSelection();
    void loadThumbnails(generation, next);
  }

  function renderInfo() {
    if (!pdf) {
      info.hidden = true;
      return;
    }
    const doc = pdf;
    info.hidden = false;
    const perPageSelect = select(
      [
        { value: '1', label: '1 oldal egy lapon' },
        { value: '2', label: '2 oldal egy lapon' },
        { value: '4', label: '4 oldal egy lapon' },
      ],
      String(perPage) as '1' | '2' | '4',
      (v) => {
        perPage = Number(v) as 1 | 2 | 4;
        saveSettings({ pdfPerPage: perPage });
        syncSelection();
      },
    );
    info.replaceChildren(
      h('strong', {}, doc.name),
      h('span', { class: 'muted' }, `${doc.pages.length} oldal`),
      h('label', { class: 'field' }, 'Nyomtatandó oldalak', rangeInput),
      rangeError,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'small', onclick: () => { selected = new Set(doc.pages.map((_, i) => i + 1)); syncSelection(); } }, 'Mind'),
        h('button', { class: 'small', onclick: () => { selected.clear(); syncSelection(); } }, 'Egyik sem'),
      ),
      h('label', { class: 'field' }, 'Oldalak egy lapon', perPageSelect),
    );
  }

  function renderGrid() {
    thumbButtons.length = 0;
    if (!pdf) {
      grid.replaceChildren();
      return;
    }
    grid.replaceChildren(
      ...pdf.pages.map((page, i) => {
        const n = i + 1;
        const placeholder = h('div', { class: 'thumb-placeholder' });
        placeholder.style.aspectRatio = `${page.widthPt} / ${page.heightPt}`;
        const button = h(
          'button',
          {
            class: 'page-thumb',
            'aria-label': `${n}. oldal`,
            onclick: () => {
              if (selected.has(n)) selected.delete(n);
              else selected.add(n);
              syncSelection();
            },
          },
          placeholder,
          h('span', { class: 'num' }, String(n)),
        );
        thumbButtons.push(button);
        return button;
      }),
    );
  }

  function syncSelection() {
    thumbButtons.forEach((b, i) => b.classList.toggle('selected', selected.has(i + 1)));
    rangeInput.value = formatPageRange([...selected]);
    rangeError.textContent = '';
    const count = selected.size;
    previewBtn.disabled = count === 0;
    previewBtn.textContent =
      count === 0 ? 'Válassz ki legalább egy oldalt' : `Előnézet és nyomtatás (${Math.ceil(count / perPage)} lap)`;
  }

  function applyRange() {
    if (!pdf) return;
    const result = parsePageRange(rangeInput.value, pdf.pages.length);
    if (!result.ok) {
      rangeError.textContent = result.error;
      return;
    }
    selected = new Set(result.pages);
    syncSelection();
  }

  async function loadThumbnails(gen: number, doc: LoadedPdf) {
    for (let i = 0; i < doc.pages.length; i++) {
      if (gen !== generation) return;
      try {
        const dpi = (THUMB_WIDTH_PX / doc.pages[i].widthPt) * 72;
        const blob = await renderPdfPage(doc, i + 1, dpi);
        if (gen !== generation) return;
        const url = URL.createObjectURL(blob);
        thumbUrls.push(url);
        thumbButtons[i]?.firstElementChild?.replaceWith(h('img', { src: url, alt: '' }));
      } catch {
        // A missing thumbnail does not block printing; the placeholder stays.
      }
    }
  }

  async function showPreview() {
    if (!pdf || selected.size === 0) return;
    const doc = pdf;
    const job: PrintJob = {
      title: doc.name.replace(/\.pdf$/i, ''),
      paperId: 'A4',
      layoutId: PER_PAGE_LAYOUT[perPage],
      borderless: false,
      items: [...selected]
        .sort((a, b) => a - b)
        .map((n) => ({ id: `pdf-${n}`, source: { type: 'pdfPage' as const, pdf: doc, pageNumber: n }, fit: 'fit' as const, copies: 1 })),
    };
    try {
      await openPreview(job);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  return root;
}
```

- [ ] **Step 2: Typecheck and tests**

Run: `npx tsc --noEmit` then `npm test`
Expected: no type errors, all PASS.

- [ ] **Step 3: Manual check**

Create test PDFs in the scratch folder. Any multi-page PDF works, e.g. "Print to PDF" from a browser. Make one password-protected copy with any PDF tool, or skip that check and note it in `docs/teszteles.md`.

Run `npm run dev`:
1. Open a 5+ page PDF: the name and page count appear, all pages are selected, and the thumbnails fill in one by one.
2. Tap pages: the selection toggles and the range field updates (e.g. "1-2, 4").
3. Type "2-3" and leave the field: only pages 2 and 3 are selected. Typing "abc" shows the red Hungarian error.
4. Choose "2 oldal egy lapon": the button shows the halved sheet count. The preview shows two pages per sheet, turned sideways.
5. Print: sharp text in the print dialog.
6. PDF / Megosztás: the downloaded PDF has selectable text (vector pages), not a blurry image.
7. Password-protected PDF: the dialog asks for the password, a wrong one shows "Hibás jelszó", and the right one opens it. Its PDF export works through the raster fallback.
8. Open a second PDF while thumbnails are still loading: no thumbnails from the first PDF appear.

- [ ] **Step 4: Commit**

```powershell
git add src/ui/pdfView.ts
git commit -m "PDF képernyő: oldalválasztás, több oldal egy lapon, jelszó" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Scan screen with corner editor

**Files:**
- Create: `src/ui/cornerEditor.ts`
- Replace: `src/ui/scanView.ts` (overwrite the placeholder completely)

**Interfaces:**
- Consumes: `fullQuad`, `defaultQuad`, `isLandscapeQuad`, `Quad` (homography); `warpPerspective`; `applyFilter`, `ScanFilter`; `loadImageFile`, `blobToPixels`, `pixelsToJpeg`, `LoadedImage`; `PixelImage`; settings; `newId`, `PrintJob`; `openPreview`
- Produces: `openCornerEditor(image: LoadedImage, initial: Quad): Promise<Quad | null>` (quad in image pixels), `createScanView(): HTMLElement`

- [ ] **Step 1: Create `src/ui/cornerEditor.ts`**

```ts
import { fullQuad, type Quad } from '../core/homography';
import type { LoadedImage } from '../image/load';
import { h } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAGNIFIER_CSS_PX = 120;
const ZOOM = 2.5;

export function openCornerEditor(image: LoadedImage, initial: Quad): Promise<Quad | null> {
  return new Promise((resolve) => {
    const quad: Quad = [{ ...initial[0] }, { ...initial[1] }, { ...initial[2] }, { ...initial[3] }];
    const url = URL.createObjectURL(image.blob);
    const img = h('img', { src: url, alt: 'A lefotózott lap', draggable: 'false' });

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${image.width} ${image.height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const polygon = document.createElementNS(SVG_NS, 'polygon');
    polygon.setAttribute('fill', 'rgba(37,99,235,0.18)');
    polygon.setAttribute('stroke', '#2563eb');
    polygon.setAttribute('stroke-width', String(Math.max(image.width, image.height) / 250));
    svg.append(polygon);

    const handles = quad.map(() => h('div', { class: 'handle' }));
    const stage = h('div', { class: 'editor-stage' }, img, svg, ...handles);
    stage.style.width = `min(100%, calc((100dvh - 190px) * ${image.width / image.height}))`;
    const magnifier = h('canvas', { class: 'magnifier', width: String(MAGNIFIER_CSS_PX * 2), height: String(MAGNIFIER_CSS_PX * 2) });

    const overlay = h(
      'div',
      { class: 'overlay' },
      h('div', { class: 'overlay-bar' },
        h('button', { class: 'ghost', onclick: () => finish(null) }, '✕ Mégse'),
        h('span', { class: 'grow' }, 'Húzd a pöttyöket a lap négy sarkára')),
      h('div', { class: 'overlay-body' }, stage),
      h('div', { class: 'overlay-actions' },
        h('button', {
          onclick: () => {
            fullQuad(image.width, image.height).forEach((p, i) => { quad[i] = p; });
            update();
          },
        }, 'Teljes kép'),
        h('button', { class: 'primary', onclick: () => finish(quad) }, 'Kész')),
      magnifier,
    );
    const observer = new ResizeObserver(() => update());

    function finish(result: Quad | null) {
      observer.disconnect();
      URL.revokeObjectURL(url);
      overlay.remove();
      resolve(result);
    }

    function update() {
      const s = stage.clientWidth / image.width;
      polygon.setAttribute('points', quad.map((p) => `${p.x},${p.y}`).join(' '));
      handles.forEach((el, i) => {
        el.style.left = `${quad[i].x * s}px`;
        el.style.top = `${quad[i].y * s}px`;
      });
    }

    function drawMagnifier(x: number, y: number, s: number, clientX: number) {
      const ctx = magnifier.getContext('2d');
      if (!ctx) return;
      const size = magnifier.width;
      const k = (size / MAGNIFIER_CSS_PX) * ZOOM * s; // canvas px per image px
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);
      ctx.setTransform(k, 0, 0, k, size / 2 - x * k, size / 2 - y * k);
      ctx.drawImage(img, 0, 0, image.width, image.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.stroke();
      const fingerOnRight = clientX > window.innerWidth / 2;
      magnifier.style.left = fingerOnRight ? '16px' : 'auto';
      magnifier.style.right = fingerOnRight ? 'auto' : '16px';
    }

    function dragTo(i: number, e: PointerEvent) {
      const rect = stage.getBoundingClientRect();
      const s = rect.width / image.width;
      const x = Math.min(Math.max((e.clientX - rect.left) / s, 0), image.width);
      const y = Math.min(Math.max((e.clientY - rect.top) / s, 0), image.height);
      quad[i] = { x, y };
      update();
      drawMagnifier(x, y, s, e.clientX);
    }

    handles.forEach((el, i) => {
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
        magnifier.style.display = 'block';
        dragTo(i, e);
      });
      el.addEventListener('pointermove', (e) => {
        if (el.hasPointerCapture(e.pointerId)) dragTo(i, e);
      });
      const end = () => {
        magnifier.style.display = 'none';
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });

    document.body.append(overlay);
    observer.observe(stage);
  });
}
```

- [ ] **Step 2: Replace `src/ui/scanView.ts`**

```ts
import { defaultQuad, isLandscapeQuad, type Quad } from '../core/homography';
import { applyFilter, type ScanFilter } from '../image/filters';
import { blobToPixels, loadImageFile, pixelsToJpeg, type LoadedImage } from '../image/load';
import type { PixelImage } from '../image/pixels';
import { warpPerspective } from '../image/warp';
import { newId, type PrintJob } from '../job';
import { loadSettings, saveSettings } from '../settings';
import { openCornerEditor } from './cornerEditor';
import { errorMessage, h, pickFiles, select, toast } from './dom';
import { openPreview } from './preview';

interface ScanPage {
  id: string;
  original: LoadedImage;
  quad: Quad;
  /** straightened, unfiltered JPEG; filters are re-applied from this */
  warped: Blob;
  result: LoadedImage;
  url: string;
}

const SCAN_MAX_DIM = 2500;
const A4_SHORT_PX = 1654; // 210 mm at 200 dpi
const A4_LONG_PX = 2339; // 297 mm at 200 dpi
const FILTER_OPTIONS: { value: ScanFilter; label: string }[] = [
  { value: 'document', label: 'Dokumentum (fehér háttér, kevés tinta)' },
  { value: 'bw', label: 'Fekete-fehér' },
  { value: 'color', label: 'Eredeti színes' },
];

export function createScanView(): HTMLElement {
  let filter: ScanFilter = loadSettings().scanFilter;
  const pages: ScanPage[] = [];
  let busy = false;

  const cameraBtn = h('button', { class: 'primary grow' }, '📷 Fotó készítése');
  const galleryBtn = h('button', { class: 'grow' }, '🖼️ Kép választása');
  const filterSelect = select(FILTER_OPTIONS, filter, (v) => {
    filter = v;
    saveSettings({ scanFilter: v });
    void refilterAll();
  });
  const status = h('p', { class: 'muted' });
  const list = h('div', { class: 'stack' });
  const previewBtn = h('button', { class: 'primary', disabled: true }, 'Előnézet, nyomtatás, PDF');
  const root = h(
    'section',
    { class: 'stack' },
    h('div', { class: 'row' }, cameraBtn, galleryBtn),
    h('label', { class: 'field' }, 'Szűrő', filterSelect),
    status,
    list,
    h('div', { class: 'bottom-action' }, previewBtn),
  );

  cameraBtn.addEventListener('click', () => void addFrom(true));
  galleryBtn.addEventListener('click', () => void addFrom(false));
  previewBtn.addEventListener('click', () => void showPreview());

  function setBusy(text: string | null) {
    busy = text !== null;
    status.textContent = text ?? '';
    cameraBtn.disabled = busy;
    galleryBtn.disabled = busy;
    filterSelect.disabled = busy;
    renderAction();
  }

  async function filtered(px: PixelImage): Promise<LoadedImage> {
    const out = applyFilter(px, filter);
    return { blob: await pixelsToJpeg(out), width: out.width, height: out.height };
  }

  async function processPage(id: string, original: LoadedImage, quad: Quad): Promise<ScanPage> {
    const src = await blobToPixels(original.blob);
    const landscape = isLandscapeQuad(quad);
    const straight = warpPerspective(
      src,
      quad,
      landscape ? A4_LONG_PX : A4_SHORT_PX,
      landscape ? A4_SHORT_PX : A4_LONG_PX,
    );
    const warped = await pixelsToJpeg(straight);
    const result = await filtered(straight);
    return { id, original, quad, warped, result, url: URL.createObjectURL(result.blob) };
  }

  async function addFrom(capture: boolean) {
    const files = await pickFiles('image/*', { multiple: !capture, capture });
    for (const file of files) {
      try {
        setBusy('Kép betöltése…');
        const original = await loadImageFile(file, SCAN_MAX_DIM);
        setBusy(null);
        const quad = await openCornerEditor(original, defaultQuad(original.width, original.height));
        if (!quad) continue;
        setBusy('Lap kiegyenesítése…');
        pages.push(await processPage(newId('lap'), original, quad));
      } catch (e) {
        toast(errorMessage(e), 'error');
      } finally {
        setBusy(null);
      }
    }
    render();
  }

  async function refilterAll() {
    if (pages.length === 0) return;
    setBusy('Szűrő alkalmazása…');
    try {
      for (const page of pages) {
        const next = await filtered(await blobToPixels(page.warped));
        URL.revokeObjectURL(page.url);
        page.result = next;
        page.url = URL.createObjectURL(next.blob);
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
      render();
    }
  }

  async function editCorners(page: ScanPage) {
    const quad = await openCornerEditor(page.original, page.quad);
    if (!quad) return;
    setBusy('Lap kiegyenesítése…');
    try {
      const next = await processPage(page.id, page.original, quad);
      URL.revokeObjectURL(page.url);
      Object.assign(page, next);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
      render();
    }
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    [pages[index], pages[target]] = [pages[target], pages[index]];
    render();
  }

  function remove(index: number) {
    URL.revokeObjectURL(pages[index].url);
    pages.splice(index, 1);
    render();
  }

  function renderAction() {
    previewBtn.disabled = busy || pages.length === 0;
    previewBtn.textContent = pages.length > 0 ? `Előnézet, nyomtatás, PDF (${pages.length} lap)` : 'Előnézet, nyomtatás, PDF';
  }

  function render() {
    if (pages.length === 0) {
      list.replaceChildren(
        h('div', { class: 'empty' }, 'Fotózd le a papírt felülről, jó fényben. Utána a sarkokat még igazíthatod.'),
      );
    } else {
      list.replaceChildren(
        ...pages.map((page, i) =>
          h(
            'div',
            { class: 'card item-row' },
            h('img', { class: 'thumb doc', src: page.url, alt: `${i + 1}. lap` }),
            h(
              'div',
              { class: 'stack grow' },
              h('strong', {}, `${i + 1}. lap`),
              h(
                'div',
                { class: 'row' },
                h('button', { class: 'small', onclick: () => void editCorners(page) }, '✏️ Sarkok'),
                h('button', { class: 'small', 'aria-label': 'Feljebb', disabled: i === 0, onclick: () => move(i, -1) }, '⬆️'),
                h('button', { class: 'small', 'aria-label': 'Lejjebb', disabled: i === pages.length - 1, onclick: () => move(i, 1) }, '⬇️'),
                h('button', { class: 'small danger', 'aria-label': 'Törlés', onclick: () => remove(i) }, '🗑️'),
              ),
            ),
          ),
        ),
      );
    }
    renderAction();
  }

  async function showPreview() {
    const job: PrintJob = {
      title: 'szkenneles',
      paperId: 'A4',
      layoutId: 'grid1',
      borderless: false,
      items: pages.map((p) => ({
        id: p.id,
        source: { type: 'image' as const, blob: p.result.blob, width: p.result.width, height: p.result.height },
        fit: 'fit' as const,
        copies: 1,
      })),
    };
    try {
      await openPreview(job);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  render();
  return root;
}
```

- [ ] **Step 3: Typecheck and tests**

Run: `npx tsc --noEmit` then `npm test`
Expected: no type errors, all PASS.

- [ ] **Step 4: Manual check**

Use a photo of a sheet of paper taken at an angle (any phone photo copied to the PC works).

Run `npm run dev`:
1. "🖼️ Kép választása" opens the corner editor with four handles inset from the edges.
2. While dragging a handle, the magnifier appears on the side away from the finger with a red crosshair. Releasing the handle hides it.
3. "Kész": the list shows "1. lap" with a straightened, white-background thumbnail.
4. Switch the filter to "Fekete-fehér" and "Eredeti színes": the thumbnails update. The choice is remembered after reload.
5. Add a second page, then reorder it with ⬆️ ⬇️ and delete it with 🗑️.
6. "✏️ Sarkok" reopens the editor with the previous corners.
7. Preview: every page fills an A4 sheet with a 5 mm margin. Printing and PDF export work.
8. A landscape document (quad wider than tall) is straightened to landscape and turned onto the portrait A4 page.

- [ ] **Step 5: Commit**

```powershell
git add src/ui/cornerEditor.ts src/ui/scanView.ts
git commit -m "Szkennelés: sarkok igazítása, kiegyenesítés, szűrők" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: PWA, icons, deployment workflow and docs

**Files:**
- Create: `scripts/make-icons.mjs`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png` (generated), `.github/workflows/deploy.yml`, `docs/teszteles.md`, `docs/kozzetetel.md`
- Modify: `vite.config.ts`, `tsconfig.json`, `src/main.ts`

**Interfaces:**
- Consumes: the finished app
- Produces: an installable, offline-capable build in `dist/`, plus automatic deployment to GitHub Pages on every push to `main`

- [ ] **Step 1: Create `scripts/make-icons.mjs`**

```js
// Generates the app icons (blue background, white printer) without any dependencies.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BLUE = [37, 99, 235];
const WHITE = [255, 255, 255];
// [x0, y0, x1, y1, colour] in 0..1 units; later shapes paint over earlier ones.
const SHAPES = [
  [0.32, 0.2, 0.68, 0.37, WHITE], // paper going in
  [0.22, 0.4, 0.78, 0.66, WHITE], // printer body
  [0.28, 0.56, 0.72, 0.6, BLUE], // output slot
  [0.32, 0.6, 0.68, 0.8, WHITE], // printed sheet
  [0.37, 0.66, 0.63, 0.68, BLUE], // text line
  [0.37, 0.71, 0.58, 0.73, BLUE], // text line
];

function colourAt(u, v) {
  let colour = BLUE;
  for (const [x0, y0, x1, y1, c] of SHAPES) {
    if (u >= x0 && u < x1 && v >= y0 && v < y1) colour = c;
  }
  return colour;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function renderPng(size) {
  const SS = 4; // 4×4 supersampling for smooth edges
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = colourAt((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          sum[0] += c[0];
          sum[1] += c[1];
          sum[2] += c[2];
        }
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = Math.round(sum[0] / (SS * SS));
      raw[o + 1] = Math.round(sum[1] / (SS * SS));
      raw[o + 2] = Math.round(sum[2] / (SS * SS));
      raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(`public/icons/${name}`, renderPng(size));
  console.log(`public/icons/${name} (${size}×${size})`);
}
```

Run: `npm run icons`
Expected: three files listed. Open `public/icons/icon-512.png` and check it shows a white printer on blue.

- [ ] **Step 2: Enable the PWA in `vite.config.ts`**

Replace the whole file:
```ts
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // pdf.js 4 uses top-level await, which needs an ES2022 target (iOS 15+, Chrome 89+).
  build: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Wifi Nyomtató',
        short_name: 'Nyomtató',
        description: 'Reklámmentes nyomtatás fotókhoz, PDF-ekhez és szkennelt dokumentumokhoz.',
        lang: 'hu',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#2563eb',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,ico,webmanifest}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
```

In `tsconfig.json`, change the `types` line to:
```json
    "types": ["vite/client", "node", "vite-plugin-pwa/client"],
```

In `src/main.ts`, add after the `./styles.css` import:
```ts
import { registerSW } from 'virtual:pwa-register';
```
and add as the last line of the file:
```ts
registerSW({ immediate: true });
```

- [ ] **Step 3: Build and check offline behaviour**

Run: `npm run build`
Expected: the typecheck passes, and `dist/` contains `index.html`, `manifest.webmanifest`, `sw.js` and an `assets/pdf.worker.min-*.mjs`.

Run: `npm run preview` and open `http://localhost:4173/`.
Check:
1. In DevTools → Application, the manifest shows "Wifi Nyomtató" with icons and the service worker is activated.
2. Switch the Network panel to "Offline" and reload: the app still loads, and a PDF still opens (the worker comes from the cache).

- [ ] **Step 4: Create `.github/workflows/deploy.yml`**

```yaml
name: Közzététel GitHub Pagesre

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

- [ ] **Step 5: Create `docs/kozzetetel.md`**

```markdown
# Közzététel GitHub Pagesen

1. Regisztrálj ingyenes fiókot a https://github.com oldalon.
2. Hozz létre egy új tárolót (New repository) `nyomtato` néven, **Public** láthatósággal.
3. A tároló oldalán: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. A projekt mappájában futtasd (a `FELHASZNALONEV` helyére a saját GitHub-neved kerül):

       git remote add origin https://github.com/FELHASZNALONEV/nyomtato.git
       git push -u origin main

5. A tároló **Actions** fülén várd meg, amíg a „Közzététel GitHub Pagesre” zöld pipát kap.
6. Az app címe: `https://FELHASZNALONEV.github.io/nyomtato/`. Ezt a linket oszthatod meg.

## Telepítés a telefonra

- **iPhone (Safari):** nyisd meg a linket → Megosztás gomb → **Főképernyőhöz adás**.
- **Android (Chrome):** nyisd meg a linket → ⋮ menü → **Alkalmazás telepítése** (vagy „Hozzáadás a kezdőképernyőhöz”).

## Frissítés

Minden új `git push` után az oldal pár perc alatt frissül. A telefonokon az app a következő megnyitáskor tölti le az új verziót.
```

- [ ] **Step 6: Create `docs/teszteles.md`**

```markdown
# Kézi tesztelés valódi telefonon

A teszteket a közzétett HTTPS linken kell elvégezni, mert a telepítés és az offline működés csak így próbálható ki.

| # | Teendő | iPhone Safari | iPhone főképernyőről | Android Chrome | Android telepítve |
|---|--------|---------------|----------------------|----------------|-------------------|
| 1 | 3 fotó, „4 kép egy lapon”, Nyomtatás gomb → a wifis nyomtató megjelenik, a lap kijön | ☐ | ☐ | ☐ | ☐ |
| 2 | Ugyanez a „PDF / Megosztás” gombbal → Nyomtatás a megosztás menüből | ☐ | ☐ | ☐ | ☐ |
| 3 | Igazolványkép: 30 db egy A4-en, a méret vonalzóval mérve 35×45 mm | ☐ | ☐ | ☐ | ☐ |
| 4 | 10×15-ös fotópapír, szegély nélkül → a kép kitölti a lapot (ha a nyomtató tudja) | ☐ | ☐ | ☐ | ☐ |
| 5 | Vágás és forgatás után a nyomat a szerkesztett képet mutatja | ☐ | ☐ | ☐ | ☐ |
| 6 | PDF: csak a 2–3. oldal, „2 oldal egy lapon” → 1 lap, éles szöveg | ☐ | ☐ | ☐ | ☐ |
| 7 | Jelszavas PDF: jelszókérés, hibás jelszó jelzése, helyes jelszóval nyomtatás | ☐ | ☐ | ☐ | ☐ |
| 8 | Szkennelés kamerával: sarkok igazítása, „Dokumentum” szűrő, nyomtatás | ☐ | ☐ | ☐ | ☐ |
| 9 | Szkennelés → PDF / Megosztás → mentés a Fájlokba / Drive-ra | ☐ | ☐ | ☐ | ☐ |
| 10 | Repülőgép üzemmódban az app elindul, egy PDF megnyílik | – | ☐ | – | ☐ |
| 11 | Sötét mód: minden szöveg olvasható | ☐ | ☐ | ☐ | ☐ |
| 12 | A beállítások (papír, elrendezés, szűrő) újraindítás után megmaradnak | ☐ | ☐ | ☐ | ☐ |

Ha a 4. oszlopban (iPhone főképernyőről) a Nyomtatás gomb nem nyit ablakot, az ismert iOS-korlát. A 2. sornak viszont ott is működnie kell.
```

- [ ] **Step 7: Final verification**

Run: `npm test` then `npm run build`
Expected: all tests PASS, and the build succeeds.

- [ ] **Step 8: Commit**

```powershell
git add scripts/make-icons.mjs public/icons vite.config.ts tsconfig.json src/main.ts .github/workflows/deploy.yml docs/kozzetetel.md docs/teszteles.md
git commit -m "Telepíthető app, ikonok, automatikus közzététel, tesztlista" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Publishing (creating the GitHub repository and pushing) is **not** part of this task. It needs the user's own GitHub account and their explicit go-ahead. Follow `docs/kozzetetel.md` only when they ask.
