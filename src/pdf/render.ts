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
