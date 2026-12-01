import { describe, expect, it } from 'vitest';
import { computeDrawBox, placeContent, toCssDraw, toPdfDraw } from '../../src/core/drawBox';
import { mmToPt } from '../../src/core/units';

describe('placeContent', () => {
  it('fit keeps the whole content visible and centres it', () => {
    expect(placeContent(400, 200, 100, 100, 'fit')).toEqual({ x: 0, y: 25, w: 100, h: 50 });
  });

  it('fill covers the box and overflows symmetrically', () => {
    expect(placeContent(400, 200, 100, 100, 'fill')).toEqual({ x: -50, y: 0, w: 200, h: 100 });
  });
});

describe('computeDrawBox', () => {
  const slot = { x: 10, y: 20, w: 100, h: 50 };

  it('places unrotated content inside the slot', () => {
    expect(computeDrawBox(slot, 200, 100, 'fit', false)).toEqual({ left: 10, top: 20, width: 100, height: 50, rotate: false });
  });

  it('places rotated content using the sideways slot', () => {
    expect(computeDrawBox(slot, 40, 100, 'fit', true)).toEqual({ left: 10, top: 25, width: 40, height: 100, rotate: true });
  });
});

describe('toCssDraw', () => {
  it('passes unrotated boxes through', () => {
    expect(toCssDraw({ left: 1, top: 2, width: 3, height: 4, rotate: false })).toEqual({
      left: 1, top: 2, width: 3, height: 4, transform: 'none',
    });
  });

  it('centres the unrotated element on the visual box before turning it 90°', () => {
    expect(toCssDraw({ left: 10, top: 25, width: 40, height: 100, rotate: true })).toEqual({
      left: 40, top: -5, width: 40, height: 100, transform: 'rotate(90deg)',
    });
  });
});

describe('toPdfDraw', () => {
  it('flips the y axis for unrotated boxes', () => {
    const d = toPdfDraw({ left: 0, top: 0, width: 25.4, height: 25.4, rotate: false }, 297);
    expect(d.x).toBeCloseTo(0, 6);
    expect(d.y).toBeCloseTo(mmToPt(297) - 72, 6);
    expect(d.width).toBeCloseTo(72, 6);
    expect(d.height).toBeCloseTo(72, 6);
    expect(d.rotateDeg).toBe(0);
  });

  it('anchors rotated boxes at the visual top-left and turns clockwise', () => {
    const d = toPdfDraw({ left: 10, top: 25, width: 40, height: 100, rotate: true }, 297);
    expect(d.x).toBeCloseTo(mmToPt(10), 6);
    expect(d.y).toBeCloseTo(mmToPt(272), 6);
    expect(d.width).toBeCloseTo(mmToPt(40), 6);
    expect(d.height).toBeCloseTo(mmToPt(100), 6);
    expect(d.rotateDeg).toBe(-90);
  });
});
