import { describe, expect, it } from 'vitest';
import { rotatedSize } from '../../src/image/transform';

describe('rotatedSize', () => {
  it('swaps sides for quarter turns only', () => {
    expect(rotatedSize(40, 30, 0)).toEqual({ w: 40, h: 30 });
    expect(rotatedSize(40, 30, 90)).toEqual({ w: 30, h: 40 });
    expect(rotatedSize(40, 30, 180)).toEqual({ w: 40, h: 30 });
    expect(rotatedSize(40, 30, 270)).toEqual({ w: 30, h: 40 });
  });
});
