import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addPrinter, getSelectedPrinter, loadPrinterState, removePrinter, selectPrinter,
} from '../src/printers';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    raw: map,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('printers', () => {
  it('starts empty with nothing selected', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    expect(loadPrinterState()).toEqual({ printers: [], selectedId: null });
    expect(getSelectedPrinter()).toBeNull();
  });

  it('adds trimmed printers and rejects empty or duplicate names', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const first = addPrinter('  Nappali HP  ');
    expect(first).toMatchObject({ ok: true });
    expect(loadPrinterState().printers.map((p) => p.name)).toEqual(['Nappali HP']);
    expect(addPrinter('   ')).toEqual({ ok: false, error: 'Add meg a nyomtató nevét.' });
    expect(addPrinter('nappali hp')).toEqual({ ok: false, error: 'Ilyen nevű nyomtató már van a listában.' });
  });

  it('selects a printer and remembers it', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const added = addPrinter('Iroda Canon');
    if (!added.ok) throw new Error('add failed');
    selectPrinter(added.printer.id);
    expect(getSelectedPrinter()?.name).toBe('Iroda Canon');
    selectPrinter(null);
    expect(getSelectedPrinter()).toBeNull();
  });

  it('removing the selected printer clears the selection', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const a = addPrinter('A');
    const b = addPrinter('B');
    if (!a.ok || !b.ok) throw new Error('add failed');
    selectPrinter(a.printer.id);
    removePrinter(a.printer.id);
    expect(loadPrinterState()).toEqual({ printers: [b.printer], selectedId: null });
  });

  it('ignores corrupt storage and selections that point nowhere', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    storage.raw.set('wifi-nyomtato.printers.v1', 'not json');
    expect(loadPrinterState()).toEqual({ printers: [], selectedId: null });
    storage.raw.set('wifi-nyomtato.printers.v1', '{"printers":[{"id":"x","name":"X"},{"id":5}],"selectedId":"missing"}');
    expect(loadPrinterState()).toEqual({ printers: [{ id: 'x', name: 'X' }], selectedId: null });
  });

  it('works without storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadPrinterState()).toEqual({ printers: [], selectedId: null });
    expect(addPrinter('X')).toMatchObject({ ok: true });
  });
});
