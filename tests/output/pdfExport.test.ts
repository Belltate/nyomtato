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
