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
