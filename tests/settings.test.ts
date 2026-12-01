import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/settings';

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

describe('settings', () => {
  it('falls back to defaults when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings({ borderless: true })).not.toThrow();
  });

  it('round-trips saved values', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    saveSettings({ paperId: '10x15', layoutId: 'id35x45', pdfPerPage: 2 });
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, paperId: '10x15', layoutId: 'id35x45', pdfPerPage: 2 });
  });

  it('replaces corrupt or unknown values with defaults', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    storage.raw.set('wifi-nyomtato.settings.v1', '{"layoutId":"nope","borderless":"yes","scanFilter":"bw"}');
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, scanFilter: 'bw' });
    storage.raw.set('wifi-nyomtato.settings.v1', 'not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
