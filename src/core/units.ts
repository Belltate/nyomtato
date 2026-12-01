export const MM_PER_INCH = 25.4;

export function mmToPt(mm: number): number {
  return (mm / MM_PER_INCH) * 72;
}

export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export type PaperId = 'A4' | 'A5' | '10x15';

export interface PaperSize {
  id: PaperId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PAPERS: Record<PaperId, PaperSize> = {
  A4: { id: 'A4', label: 'A4 (21×29,7 cm)', widthMm: 210, heightMm: 297 },
  A5: { id: 'A5', label: 'A5 (14,8×21 cm)', widthMm: 148, heightMm: 210 },
  '10x15': { id: '10x15', label: '10×15 cm fotópapír', widthMm: 101.6, heightMm: 152.4 },
};
