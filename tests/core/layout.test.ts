import { describe, expect, it } from 'vitest';
import { LAYOUTS, computeSlots, needsRotation, paginate, type Rect } from '../../src/core/layout';
import { PAPERS } from '../../src/core/units';

const A4 = PAPERS.A4;

function expectRect(actual: Rect, expected: Rect) {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
  expect(actual.w).toBeCloseTo(expected.w, 6);
  expect(actual.h).toBeCloseTo(expected.h, 6);
}

describe('computeSlots – grids', () => {
  it('grid1 fills the printable area inside a 5 mm margin', () => {
    expect(computeSlots(A4, LAYOUTS.grid1, false)).toEqual([{ x: 5, y: 5, w: 200, h: 287 }]);
  });

  it('grid1 borderless covers the whole sheet', () => {
    expect(computeSlots(A4, LAYOUTS.grid1, true)).toEqual([{ x: 0, y: 0, w: 210, h: 297 }]);
  });

  it('grid2 stacks two landscape slots with a 3 mm gap', () => {
    expect(computeSlots(A4, LAYOUTS.grid2, false)).toEqual([
      { x: 5, y: 5, w: 200, h: 142 },
      { x: 5, y: 150, w: 200, h: 142 },
    ]);
  });

  it('grid4 is 2×2 in reading order', () => {
    const s = computeSlots(A4, LAYOUTS.grid4, false);
    expect(s).toHaveLength(4);
    expect(s[0]).toEqual({ x: 5, y: 5, w: 98.5, h: 142 });
    expect(s[1]).toEqual({ x: 106.5, y: 5, w: 98.5, h: 142 });
    expect(s[2]).toEqual({ x: 5, y: 150, w: 98.5, h: 142 });
  });

  it('grid6 and grid9 have the right slot counts', () => {
    expect(computeSlots(A4, LAYOUTS.grid6, false)).toHaveLength(6);
    expect(computeSlots(A4, LAYOUTS.grid9, false)).toHaveLength(9);
  });
});

describe('computeSlots – fixed sizes', () => {
  it('fits 30 ID photos on A4, centred', () => {
    const s = computeSlots(A4, LAYOUTS.id35x45, false);
    expect(s).toHaveLength(30);
    expectRect(s[0], { x: 11.5, y: 6, w: 35, h: 45 });
    expect(s[1].x).toBeCloseTo(49.5, 6);
  });

  it('turns 10×15 photos sideways on A4 to fit two', () => {
    const s = computeSlots(A4, LAYOUTS.size10x15, false);
    expect(s).toHaveLength(2);
    expectRect(s[0], { x: 30, y: 47, w: 150, h: 100 });
    expectRect(s[1], { x: 30, y: 150, w: 150, h: 100 });
  });

  it('fits two 13×18 and four 9×13 photos on A4', () => {
    const big = computeSlots(A4, LAYOUTS.size13x18, false);
    expect(big).toHaveLength(2);
    expectRect(big[0], { x: 15, y: 17, w: 180, h: 130 });
    const small = computeSlots(A4, LAYOUTS.size9x13, false);
    expect(small).toHaveLength(4);
    expectRect(small[0], { x: 13.5, y: 17, w: 90, h: 130 });
  });

  it('returns no slots when the size does not fit the paper', () => {
    expect(computeSlots(PAPERS['10x15'], LAYOUTS.size10x15, false)).toEqual([]);
  });

  it('fits a 10×15 photo on 10×15 paper when borderless', () => {
    const s = computeSlots(PAPERS['10x15'], LAYOUTS.size10x15, true);
    expect(s).toHaveLength(1);
    expectRect(s[0], { x: 0.8, y: 1.2, w: 100, h: 150 });
  });
});

describe('needsRotation', () => {
  const landscapeSlot = { x: 0, y: 0, w: 200, h: 142 };
  const portraitSlot = { x: 0, y: 0, w: 98.5, h: 142 };

  it('rotates portrait items into landscape slots and vice versa', () => {
    expect(needsRotation(0.75, landscapeSlot)).toBe(true);
    expect(needsRotation(1.5, portraitSlot)).toBe(true);
  });

  it('keeps matching orientations and square items as they are', () => {
    expect(needsRotation(1.5, landscapeSlot)).toBe(false);
    expect(needsRotation(0.7, portraitSlot)).toBe(false);
    expect(needsRotation(1, landscapeSlot)).toBe(false);
  });
});

describe('paginate', () => {
  const slots2 = computeSlots(A4, LAYOUTS.grid2, false);

  it('expands copies and fills pages in order', () => {
    const pages = paginate(
      [
        { id: 'a', aspect: 1.5, copies: 2 },
        { id: 'b', aspect: 1.5, copies: 1 },
      ],
      slots2,
    );
    expect(pages).toHaveLength(2);
    expect(pages[0].placements.map((p) => p.itemId)).toEqual(['a', 'a']);
    expect(pages[1].placements.map((p) => p.itemId)).toEqual(['b']);
    expect(pages[1].placements[0].slot).toEqual(slots2[0]);
  });

  it('marks rotation per placement', () => {
    const [page] = paginate([{ id: 'p', aspect: 0.75, copies: 1 }], slots2);
    expect(page.placements[0].rotate).toBe(true);
  });

  it('skips items with zero copies and returns nothing without slots', () => {
    expect(paginate([{ id: 'a', aspect: 1, copies: 0 }], slots2)).toEqual([]);
    expect(paginate([{ id: 'a', aspect: 1, copies: 3 }], [])).toEqual([]);
  });
});
