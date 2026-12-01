import { describe, expect, it } from 'vitest';
import { applyFilter, boxBlur, toGray } from '../../src/image/filters';
import type { PixelImage } from '../../src/image/pixels';

/** 20×20 shadowed grey "paper" (180) with a dark 2×2 "letter" (40) in the middle. */
function shadowedPage(): PixelImage {
  const width = 20;
  const height = 20;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = x >= 9 && x <= 10 && y >= 9 && y <= 10 ? 40 : 180;
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const at = (img: PixelImage, x: number, y: number) => img.data[(y * img.width + x) * 4];

describe('toGray', () => {
  it('uses luminance weights', () => {
    const img = { data: new Uint8ClampedArray([255, 0, 0, 255]), width: 1, height: 1 };
    expect(toGray(img)[0]).toBeCloseTo(0.299 * 255, 3);
  });
});

describe('boxBlur', () => {
  it('keeps constant images constant', () => {
    const out = boxBlur(new Float32Array(9).fill(7), 3, 3, 1);
    expect([...out]).toEqual(new Array(9).fill(7));
  });

  it('averages within the clamped window', () => {
    expect([...boxBlur(new Float32Array([0, 3, 6]), 3, 1, 1)]).toEqual([1.5, 3, 4.5]);
  });
});

describe('applyFilter', () => {
  it('color returns an unchanged copy', () => {
    const src = shadowedPage();
    const out = applyFilter(src, 'color');
    expect(out).not.toBe(src);
    expect([...out.data]).toEqual([...src.data]);
  });

  it('document whitens the shadowed background and keeps text dark', () => {
    const out = applyFilter(shadowedPage(), 'document');
    expect(at(out, 0, 0)).toBe(255);
    expect(at(out, 9, 9)).toBeLessThan(60);
  });

  it('bw produces pure black and white', () => {
    const out = applyFilter(shadowedPage(), 'bw');
    expect(at(out, 0, 0)).toBe(255);
    expect(at(out, 9, 9)).toBe(0);
    expect(out.data[3]).toBe(255);
  });
});
