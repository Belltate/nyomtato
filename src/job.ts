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
