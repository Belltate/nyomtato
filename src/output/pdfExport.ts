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
          const srcPage = src.getPage(s.pageNumber - 1);
          // pdf-lib refuses pages without a Contents entry (e.g. blank pages); give them an empty stream.
          if (!srcPage.node.Contents()) {
            srcPage.node.addContentStream(src.context.register(src.context.stream('')));
          }
          const embeddedPage = await out.embedPage(srcPage);
          // Embed now, so problems surface here (and fall back to the raster) instead of in save().
          await embeddedPage.embed();
          result = embeddedPage;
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
