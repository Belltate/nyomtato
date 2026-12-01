import { describe, expect, it } from 'vitest';
import { PAPERS, mmToPt, mmToPx } from '../../src/core/units';

describe('units', () => {
  it('converts millimetres to PDF points', () => {
    expect(mmToPt(25.4)).toBeCloseTo(72, 6);
    expect(mmToPt(210)).toBeCloseTo(595.28, 2);
  });

  it('converts millimetres to whole pixels at a given dpi', () => {
    expect(mmToPx(210, 200)).toBe(1654);
    expect(mmToPx(297, 200)).toBe(2339);
  });

  it('defines the supported papers in portrait orientation', () => {
    expect(PAPERS.A4).toMatchObject({ widthMm: 210, heightMm: 297 });
    expect(PAPERS.A5).toMatchObject({ widthMm: 148, heightMm: 210 });
    expect(PAPERS['10x15']).toMatchObject({ widthMm: 101.6, heightMm: 152.4 });
  });
});
