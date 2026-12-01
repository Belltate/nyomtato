import { computeHomography, isConvexQuad, type Quad } from '../core/homography';
import type { PixelImage } from './pixels';

/** Straightens the quad area of `src` into an outW × outH image (bilinear sampling). */
export function warpPerspective(src: PixelImage, quad: Quad, outW: number, outH: number): PixelImage {
  if (!isConvexQuad(quad)) {
    throw new Error('A sarkok nem alkotnak érvényes négyszöget. Igazítsd őket a lap négy sarkára.');
  }
  const H = computeHomography(
    [{ x: 0, y: 0 }, { x: outW - 1, y: 0 }, { x: outW - 1, y: outH - 1 }, { x: 0, y: outH - 1 }],
    quad,
  );
  const out = new Uint8ClampedArray(outW * outH * 4);
  const { data, width, height } = src;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const w = H[6] * x + H[7] * y + H[8];
      const sx = Math.min(Math.max((H[0] * x + H[1] * y + H[2]) / w, 0), width - 1);
      const sy = Math.min(Math.max((H[3] * x + H[4] * y + H[5]) / w, 0), height - 1);
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(x0 + 1, width - 1);
      const y1 = Math.min(y0 + 1, height - 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;
      const o = (y * outW + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = data[i00 + c] * (1 - fx) + data[i10 + c] * fx;
        const bottom = data[i01 + c] * (1 - fx) + data[i11 + c] * fx;
        out[o + c] = top * (1 - fy) + bottom * fy;
      }
    }
  }
  return { data: out, width: outW, height: outH };
}
