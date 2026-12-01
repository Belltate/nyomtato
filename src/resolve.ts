import type { PrintJob, ResolvedImage } from './job';
import { renderPdfPage } from './pdf/render';

export class CancelledError extends Error {
  constructor() {
    super('Megszakítva.');
    this.name = 'CancelledError';
  }
}

/** Produces one image per job item: photos as they are, PDF pages rendered at `dpi`. */
export async function resolveImages(
  job: PrintJob,
  dpi: number,
  onProgress?: (done: number, total: number) => void,
  isCancelled?: () => boolean,
): Promise<Map<string, ResolvedImage>> {
  const map = new Map<string, ResolvedImage>();
  try {
    for (let i = 0; i < job.items.length; i++) {
      const item = job.items[i];
      if (isCancelled?.()) throw new CancelledError();
      const s = item.source;
      let blob: Blob;
      if (s.type === 'image') {
        blob = s.blob;
      } else {
        try {
          blob = await renderPdfPage(s.pdf, s.pageNumber, dpi);
        } catch {
          throw new Error(`A(z) ${s.pageNumber}. oldal előkészítése nem sikerült.`);
        }
      }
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
