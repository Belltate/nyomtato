import type { PixelImage } from './pixels';

export const SCAN_FILTERS = ['color', 'document', 'bw'] as const;
export type ScanFilter = (typeof SCAN_FILTERS)[number];

export function toGray(img: PixelImage): Float32Array {
  const out = new Float32Array(img.width * img.height);
  for (let i = 0; i < out.length; i++) {
    const o = i * 4;
    out[i] = 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2];
  }
  return out;
}

/** Mean filter over a (2r+1)² window, clamped at the edges, using an integral image. */
export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const stride = w + 1;
  const integral = new Float64Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      rowSum += src[y * w + x];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      out[y * w + x] = sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
    }
  }
  return out;
}

/** Divides out uneven lighting: paper becomes ~255, ink stays dark. */
function normalizedGray(img: PixelImage): Float32Array {
  const gray = toGray(img);
  const radius = Math.max(8, Math.round(Math.min(img.width, img.height) / 20));
  const background = boxBlur(gray, img.width, img.height, radius);
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    out[i] = Math.min(255, (gray[i] / Math.max(background[i], 1)) * 255);
  }
  return out;
}

const DOC_BLACK = 100;
const DOC_WHITE = 235;
const BW_THRESHOLD = 180;

export function applyFilter(img: PixelImage, filter: ScanFilter): PixelImage {
  if (filter === 'color') {
    return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
  }
  const norm = normalizedGray(img);
  const data = new Uint8ClampedArray(img.data.length);
  for (let i = 0; i < norm.length; i++) {
    const v =
      filter === 'bw'
        ? norm[i] >= BW_THRESHOLD ? 255 : 0
        : ((norm[i] - DOC_BLACK) * 255) / (DOC_WHITE - DOC_BLACK);
    const o = i * 4;
    data[o] = v;
    data[o + 1] = v;
    data[o + 2] = v;
    data[o + 3] = 255;
  }
  return { data, width: img.width, height: img.height };
}
