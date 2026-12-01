/**
 * The user's own list of printer names, kept only on this device.
 * A web page cannot discover network printers, so this list is a reminder of which
 * printer to pick in the system print dialog.
 */

export interface SavedPrinter {
  id: string;
  name: string;
}

export interface PrinterState {
  printers: SavedPrinter[];
  selectedId: string | null;
}

export type AddResult = { ok: true; printer: SavedPrinter } | { ok: false; error: string };

const KEY = 'wifi-nyomtato.printers.v1';
const MAX_NAME_LENGTH = 60;

function empty(): PrinterState {
  return { printers: [], selectedId: null };
}

function sanitize(raw: unknown): PrinterState {
  if (typeof raw !== 'object' || raw === null) return empty();
  const data = raw as { printers?: unknown; selectedId?: unknown };
  const printers = Array.isArray(data.printers)
    ? data.printers.filter(
        (p): p is SavedPrinter =>
          typeof p === 'object' && p !== null && typeof (p as SavedPrinter).id === 'string' && typeof (p as SavedPrinter).name === 'string',
      ).map((p) => ({ id: p.id, name: p.name }))
    : [];
  const selectedId =
    typeof data.selectedId === 'string' && printers.some((p) => p.id === data.selectedId) ? data.selectedId : null;
  return { printers, selectedId };
}

export function loadPrinterState(): PrinterState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? sanitize(JSON.parse(raw)) : empty();
  } catch {
    return empty();
  }
}

function save(state: PrinterState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode or blocked storage: the list lasts only for this visit.
  }
}

let memoryState: PrinterState = empty();

function storageAvailable(): boolean {
  try {
    localStorage.getItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** Without storage (private mode), keep the list in memory so the app still works for this visit. */
function current(): PrinterState {
  return storageAvailable() ? loadPrinterState() : memoryState;
}

function commit(state: PrinterState): void {
  memoryState = state;
  save(state);
}

export function addPrinter(rawName: string): AddResult {
  const name = rawName.trim().slice(0, MAX_NAME_LENGTH);
  if (name === '') return { ok: false, error: 'Add meg a nyomtató nevét.' };
  const state = current();
  if (state.printers.some((p) => p.name.toLocaleLowerCase('hu') === name.toLocaleLowerCase('hu'))) {
    return { ok: false, error: 'Ilyen nevű nyomtató már van a listában.' };
  }
  const printer: SavedPrinter = { id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, name };
  commit({ ...state, printers: [...state.printers, printer] });
  return { ok: true, printer };
}

export function removePrinter(id: string): void {
  const state = current();
  commit({
    printers: state.printers.filter((p) => p.id !== id),
    selectedId: state.selectedId === id ? null : state.selectedId,
  });
}

export function selectPrinter(id: string | null): void {
  const state = current();
  commit({ ...state, selectedId: id !== null && state.printers.some((p) => p.id === id) ? id : null });
}

export function getSelectedPrinter(): SavedPrinter | null {
  const state = current();
  return state.printers.find((p) => p.id === state.selectedId) ?? null;
}
