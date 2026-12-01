import { describe, expect, it } from 'vitest';
import { formatPageRange, parsePageRange } from '../../src/core/pageRange';

describe('parsePageRange', () => {
  it('treats empty input as every page', () => {
    expect(parsePageRange('  ', 4)).toEqual({ ok: true, pages: [1, 2, 3, 4] });
  });

  it('parses single pages and ranges', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual({ ok: true, pages: [1, 2, 3, 5] });
  });

  it('supports open ranges and en dashes', () => {
    expect(parsePageRange('8-', 10)).toEqual({ ok: true, pages: [8, 9, 10] });
    expect(parsePageRange('-2', 10)).toEqual({ ok: true, pages: [1, 2] });
    expect(parsePageRange('2–4', 10)).toEqual({ ok: true, pages: [2, 3, 4] });
  });

  it('sorts and removes duplicates', () => {
    expect(parsePageRange('3,1;3', 5)).toEqual({ ok: true, pages: [1, 3] });
  });

  it('rejects pages outside the document', () => {
    expect(parsePageRange('0', 10).ok).toBe(false);
    expect(parsePageRange('12', 10).ok).toBe(false);
    expect(parsePageRange('5-2', 10).ok).toBe(false);
  });

  it('rejects malformed input with a Hungarian message', () => {
    const result = parsePageRange('abc', 10);
    expect(result).toEqual({ ok: false, error: 'Hibás rész: „abc”' });
    expect(parsePageRange('-', 10).ok).toBe(false);
    expect(parsePageRange(',', 10)).toEqual({ ok: false, error: 'Nincs kiválasztott oldal.' });
  });
});

describe('formatPageRange', () => {
  it('collapses consecutive pages', () => {
    expect(formatPageRange([7, 1, 2, 3, 5, 8])).toBe('1-3, 5, 7-8');
  });

  it('returns an empty string for no pages', () => {
    expect(formatPageRange([])).toBe('');
  });
});
