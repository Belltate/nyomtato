import { describe, expect, it } from 'vitest';
import { pdfFileName } from '../../src/output/share';

describe('pdfFileName', () => {
  it('strips accents and unsafe characters and adds the date', () => {
    expect(pdfFileName('Fotók', new Date(2026, 11, 1))).toBe('fotok-2026-12-01.pdf');
    expect(pdfFileName('Számla (március) 2.', new Date(2026, 0, 5))).toBe('szamla-marcius-2-2026-01-05.pdf');
  });

  it('uses a default name when nothing usable is left', () => {
    expect(pdfFileName('***', new Date(2026, 11, 1))).toBe('nyomtatas-2026-12-01.pdf');
  });
});
