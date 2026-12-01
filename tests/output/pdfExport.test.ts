import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream } from 'pdf-lib';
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

  it('embeds the CropBox of the source page, not the MediaBox', async () => {
    const src = await PDFDocument.create();
    src.addPage([300, 400]).setCropBox(50, 50, 200, 300);
    const pdf: LoadedPdf = { name: 'k.pdf', bytes: await src.save(), doc: null as never, pages: [{ widthPt: 200, heightPt: 300, rotate: 0 }] };
    const job = pdfJob(pdf, [1]);
    const doc = await PDFDocument.load(await buildPdf(job, planJob(job), new Map()));
    const xobjects = doc.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    const forms = xobjects.keys().map((k) => xobjects.lookup(k, PDFStream));
    expect(forms).toHaveLength(1);
    const bbox = forms[0].dict.lookup(PDFName.of('BBox'), PDFArray).asArray().map((n) => (n as PDFNumber).asNumber());
    expect(bbox).toEqual([50, 50, 250, 350]);
  });

  it('copies resources shared by several pages of one source PDF only once', async () => {
    const src = await PDFDocument.create();
    const font = await src.embedFont('Helvetica');
    for (let i = 0; i < 3; i++) src.addPage([300, 400]).drawText('x', { font, size: 12 });
    const pdf: LoadedPdf = {
      name: 'f.pdf', bytes: await src.save(), doc: null as never,
      pages: [1, 2, 3].map(() => ({ widthPt: 300, heightPt: 400, rotate: 0 })),
    };
    const job = { ...pdfJob(pdf, [1, 2, 3]), layoutId: 'grid4' as const };
    const out = await PDFDocument.load(await buildPdf(job, planJob(job), new Map()));
    const fonts = out.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Font'));
    expect(fonts).toHaveLength(1);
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

describe('buildPdf annotations', () => {
  async function annotatedSource(subtype: string): Promise<LoadedPdf> {
    const src = await PDFDocument.create();
    const page = src.addPage([300, 400]);
    const annot = src.context.register(src.context.obj({ Type: 'Annot', Subtype: subtype, Rect: [10, 10, 50, 30] }));
    page.node.set(PDFName.of('Annots'), src.context.obj([annot]));
    return { name: 'a.pdf', bytes: await src.save(), doc: null as never, pages: [{ widthPt: 300, heightPt: 400, rotate: 0 }] };
  }

  async function xobjectSubtypes(bytes: Uint8Array): Promise<string[]> {
    const doc = await PDFDocument.load(bytes);
    const xobjects = doc.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    return xobjects.keys().map((k) => (xobjects.lookup(k, PDFStream).dict.get(PDFName.of('Subtype')) as PDFName).asString());
  }

  it('uses the raster for a page with a widget annotation', async () => {
    const job = pdfJob(await annotatedSource('Widget'), [1]);
    const rasters = new Map([['p1', { blob: solidPng(3, 4, [0, 0, 255]) }]]);
    expect(await xobjectSubtypes(await buildPdf(job, planJob(job), rasters))).toEqual(['/Image']);
  });

  it('still embeds a page with only a Link annotation as a vector', async () => {
    const job = pdfJob(await annotatedSource('Link'), [1]);
    const rasters = new Map([['p1', { blob: solidPng(3, 4, [0, 0, 255]) }]]);
    expect(await xobjectSubtypes(await buildPdf(job, planJob(job), rasters))).toEqual(['/Form']);
  });
});
