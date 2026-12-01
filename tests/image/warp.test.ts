import { describe, expect, it } from 'vitest';
import { warpPerspective } from '../../src/image/warp';
import type { PixelImage } from '../../src/image/pixels';

function image(width: number, height: number, pixel: (x: number, y: number) => number[]): PixelImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
}

describe('warpPerspective', () => {
  it('returns the same pixels for the identity quad', () => {
    const src = image(2, 2, (x, y) => [x * 100, y * 100, 50, 255]);
    const out = warpPerspective(src, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], 2, 2);
    expect([...out.data]).toEqual([...src.data]);
  });

  it('extracts only the region inside the quad', () => {
    const src = image(4, 4, (x) => (x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
    const out = warpPerspective(src, [{ x: 2, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 2, y: 3 }], 2, 2);
    expect(out.width).toBe(2);
    expect(out.height).toBe(2);
    expect([...out.data].every((v) => v === 255)).toBe(true);
  });

  it('rejects a self-intersecting (bow-tie) quad with a Hungarian message', () => {
    const src = image(4, 4, () => [0, 0, 0, 255]);
    const bowTie = [{ x: 0, y: 0 }, { x: 3, y: 3 }, { x: 3, y: 0 }, { x: 0, y: 3 }] as [
      { x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number },
    ];
    expect(() => warpPerspective(src, bowTie, 2, 2)).toThrow(
      'A sarkok nem alkotnak érvényes négyszöget. Igazítsd őket a lap négy sarkára.',
    );
  });
});
