import { LAYOUTS, type LayoutId } from './core/layout';
import { PAPERS, type PaperId } from './core/units';
import { SCAN_FILTERS, type ScanFilter } from './image/filters';

export interface Settings {
  paperId: PaperId;
  layoutId: LayoutId;
  borderless: boolean;
  pdfPerPage: 1 | 2 | 4;
  scanFilter: ScanFilter;
}

export const DEFAULT_SETTINGS: Settings = {
  paperId: 'A4',
  layoutId: 'grid1',
  borderless: false,
  pdfPerPage: 1,
  scanFilter: 'document',
};

const KEY = 'wifi-nyomtato.settings.v1';

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function sanitize(raw: Record<string, unknown>): Settings {
  return {
    paperId: oneOf(raw.paperId, Object.keys(PAPERS) as PaperId[], DEFAULT_SETTINGS.paperId),
    layoutId: oneOf(raw.layoutId, Object.keys(LAYOUTS) as LayoutId[], DEFAULT_SETTINGS.layoutId),
    borderless: oneOf(raw.borderless, [true, false], DEFAULT_SETTINGS.borderless),
    pdfPerPage: oneOf(raw.pdfPerPage, [1, 2, 4] as const, DEFAULT_SETTINGS.pdfPerPage),
    scanFilter: oneOf(raw.scanFilter, SCAN_FILTERS, DEFAULT_SETTINGS.scanFilter),
  };
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_SETTINGS };
    return sanitize(parsed as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: settings simply are not remembered.
  }
  return next;
}
