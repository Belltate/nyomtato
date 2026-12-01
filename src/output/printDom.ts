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
let printToken = 0;

/** Fills the hidden #print-root so that a later window.print() prints exactly these sheets. */
export function preparePrint(job: PrintJob, plans: PagePlan[], images: ReadonlyMap<string, ResolvedImage>): number {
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
  printToken += 1;
  return printToken;
}

/** Clears the print area. With a token, only if it is still the current one (a newer preview owns it otherwise). */
export function clearPrint(token?: number): void {
  if (token !== undefined && token !== printToken) return;
  document.getElementById('print-root')?.replaceChildren();
  pageStyle?.remove();
  pageStyle = null;
}
