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
