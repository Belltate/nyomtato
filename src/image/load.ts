import type { PixelImage } from './pixels';

export interface LoadedImage {
  /** always JPEG */
  blob: Blob;
  width: number;
  height: number;
}

export async function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('A kép mentése nem sikerült.'))), 'image/jpeg', quality),
  );
}

function context(canvas: HTMLCanvasElement, readBack = false): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', readBack ? { willReadFrequently: true } : undefined);
  if (!ctx) throw new Error('A rajzolás nem támogatott ezen az eszközön.');
  return ctx;
}

/** Decodes a photo (EXIF rotation applied by the browser), shrinks it to maxDim and re-encodes as JPEG. */
export async function loadImageFile(file: Blob, maxDim: number): Promise<LoadedImage> {
  let img: HTMLImageElement;
  try {
    img = await blobToImage(file);
  } catch {
    throw new Error('Ezt a képet nem sikerült megnyitni. (A HEIC formátumot Androidon nem lehet használni.)');
  }
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = context(canvas);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await canvasToJpeg(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return { blob, width, height };
}

export async function blobToPixels(blob: Blob): Promise<PixelImage> {
  const img = await blobToImage(blob);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = context(canvas, true);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = 0;
  canvas.height = 0;
  return { data: data.data, width: data.width, height: data.height };
}

export async function pixelsToJpeg(px: PixelImage, quality = 0.92): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = px.width;
  canvas.height = px.height;
  context(canvas).putImageData(new ImageData(px.data, px.width, px.height), 0, 0);
  const blob = await canvasToJpeg(canvas, quality);
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}
