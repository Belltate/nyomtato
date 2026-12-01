export type RangeResult = { ok: true; pages: number[] } | { ok: false; error: string };

export function parsePageRange(input: string, pageCount: number): RangeResult {
  const text = input.replace(/\s+/g, '');
  if (text === '') {
    return { ok: true, pages: Array.from({ length: pageCount }, (_, i) => i + 1) };
  }
  const pages = new Set<number>();
  for (const part of text.split(/[,;]/)) {
    if (part === '') continue;
    let from: number;
    let to: number;
    const range = /^(\d*)[-–](\d*)$/.exec(part);
    if (range) {
      if (range[1] === '' && range[2] === '') return { ok: false, error: `Hibás rész: „${part}”` };
      from = range[1] === '' ? 1 : Number(range[1]);
      to = range[2] === '' ? pageCount : Number(range[2]);
    } else if (/^\d+$/.test(part)) {
      from = Number(part);
      to = from;
    } else {
      return { ok: false, error: `Hibás rész: „${part}”` };
    }
    if (from < 1 || to > pageCount || from > to) {
      return { ok: false, error: `A(z) „${part}” nincs a dokumentumban (1–${pageCount}. oldal).` };
    }
    for (let p = from; p <= to; p++) pages.add(p);
  }
  if (pages.size === 0) return { ok: false, error: 'Nincs kiválasztott oldal.' };
  return { ok: true, pages: [...pages].sort((a, b) => a - b) };
}

export function formatPageRange(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}
