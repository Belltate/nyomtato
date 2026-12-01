import { describe, expect, it } from 'vitest';
import {
  applyHomography, computeHomography, defaultQuad, fullQuad, isLandscapeQuad, type Quad,
} from '../../src/core/homography';

const unit: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

describe('computeHomography', () => {
  it('maps a square onto a scaled square', () => {
    const H = computeHomography(unit, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }]);
    const p = applyHomography(H, { x: 0.5, y: 0.5 });
    expect(p.x).toBeCloseTo(1, 9);
    expect(p.y).toBeCloseTo(1, 9);
  });

  it('maps every corner exactly for a perspective quad', () => {
    const target: Quad = [{ x: 10, y: 5 }, { x: 90, y: 15 }, { x: 80, y: 120 }, { x: 5, y: 100 }];
    const H = computeHomography(unit, target);
    unit.forEach((corner, i) => {
      const p = applyHomography(H, corner);
      expect(p.x).toBeCloseTo(target[i].x, 6);
      expect(p.y).toBeCloseTo(target[i].y, 6);
    });
  });

  it('throws for a degenerate quad', () => {
    const line: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
    expect(() => computeHomography(line, unit)).toThrow('Degenerate quad');
  });
});

describe('quads', () => {
  it('fullQuad uses the image corners', () => {
    expect(fullQuad(100, 50)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]);
  });

  it('defaultQuad is inset by 8%', () => {
    expect(defaultQuad(100, 50)[0]).toEqual({ x: 8, y: 4 });
    expect(defaultQuad(100, 50)[2]).toEqual({ x: 92, y: 46 });
  });

  it('detects landscape documents from average edge lengths', () => {
    expect(isLandscapeQuad(fullQuad(300, 200))).toBe(true);
    expect(isLandscapeQuad(fullQuad(200, 300))).toBe(false);
  });
});
