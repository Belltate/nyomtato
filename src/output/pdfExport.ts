import {
  PDFDict, PDFDocument, PDFImage, PDFName, PDFPage, clip, degrees, endPath, popGraphicsState, pushGraphicsState, rectangle,
  type PDFEmbeddedPage,
} from 'pdf-lib';
import { computeDrawBox, toPdfDraw } from '../core/drawBox';
import type { PagePlan } from '../core/layout';
import { PAPERS, mmToPt } from '../core/units';
import { itemSize, type JobItem, type PrintJob } from '../job';
import type { LoadedPdf } from '../pdf/render';

type Embedded = PDFImage | PDFEmbeddedPage;

/** True when the page has annotations (e.g. filled form fields) that embedPage would drop; links and popups do not render. */
function hasRenderedAnnotations(page: PDFPage): boolean {
  const annots = page.node.Annots();
  if (!annots) return false;
  for (let i = 0; i < annots.size(); i++) {
    const annot = annots.lookupMaybe(i, PDFDict);
    const subtype = annot?.lookup(PDFName.of('Subtype'));
    if (subtype !== PDFName.of('Link') && subtype !== PDFName.of('Popup')) return true;
  }
  return false;
}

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

  // Vector pages, embedded per source PDF in one embedPages call so that fonts/images shared
  // between its pages are copied once (embedPages shares a single object copier).
  const vectorPages = new Map<LoadedPdf, Map<number, PDFEmbeddedPage>>();

  async function embedVectorPages(pdf: LoadedPdf, pageNumbers: number[]): Promise<void> {
    const done = new Map<number, PDFEmbeddedPage>();
    vectorPages.set(pdf, done);
    let src: PDFDocument;
    try {
      src = await PDFDocument.load(pdf.bytes);
    } catch {
      return;
    }
    const numbers = pageNumbers.filter(
      (n) => pdf.pages[n - 1].rotate % 360 === 0 && n <= src.getPageCount() && !hasRenderedAnnotations(src.getPage(n - 1)),
    );
    if (numbers.length === 0) return;
    const srcPages = numbers.map((n) => {
      const page = src.getPage(n - 1);
      // pdf-lib refuses pages without a Contents entry (e.g. blank pages); give them an empty stream.
      if (!page.node.Contents()) page.node.addContentStream(src.context.register(src.context.stream('')));
      return page;
    });
    // Layout uses the CropBox (as pdf.js does), so embed exactly that area.
    const boxes = srcPages.map((p) => {
      const c = p.getCropBox();
      return { left: c.x, bottom: c.y, right: c.x + c.width, top: c.y + c.height };
    });
    let group: PDFEmbeddedPage[] | null = null;
    try {
      group = await out.embedPages(srcPages, boxes);
      for (const e of group) await e.embed();
    } catch {
      group = null;
    }
    if (group) {
      numbers.forEach((n, i) => done.set(n, group![i]));
      return;
    }
    // Something in the group failed: retry page by page so only the bad pages need the raster.
    for (let i = 0; i < numbers.length; i++) {
      try {
        const e = await out.embedPage(srcPages[i], boxes[i]);
        await e.embed();
        done.set(numbers[i], e);
      } catch {
        // raster fallback
      }
    }
  }

  async function prepareVectors(): Promise<void> {
    const wanted = new Map<LoadedPdf, Set<number>>();
    for (const plan of plans) {
      for (const placement of plan.placements) {
        const s = items.get(placement.itemId)?.source;
        if (s?.type !== 'pdfPage') continue;
        if (!wanted.has(s.pdf)) wanted.set(s.pdf, new Set());
        wanted.get(s.pdf)!.add(s.pageNumber);
      }
    }
    for (const [pdf, numbers] of wanted) await embedVectorPages(pdf, [...numbers].sort((x, y) => x - y));
  }

  async function embedItem(item: JobItem): Promise<Embedded> {
    const cached = embedded.get(item.id);
    if (cached) return cached;
    let result: Embedded | null = null;
    const s = item.source;
    if (s.type === 'image') {
      result = await embedBlob(out, s.blob);
    } else {
      result = vectorPages.get(s.pdf)?.get(s.pageNumber) ?? null;
      if (!result) {
        const raster = rasters.get(item.id);
        if (!raster) throw new Error('Hiányzó kép a PDF készítéséhez.');
        result = await embedBlob(out, raster.blob);
      }
    }
    embedded.set(item.id, result);
    return result;
  }

  await prepareVectors();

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
