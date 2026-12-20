import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  applyUiPreferences,
  DEFAULT_UI_PREFERENCES,
  loadUiPreferences,
  patchUiPreferences,
  resetUiPreferences,
  UI_PREFERENCES_STORAGE_KEY,
} from './uiPreferences';

function createDomStubs() {
  const storage = new Map<string, string>();
  const styleProps = new Map<string, string>();
  const classSet = new Set<string>(['dark']);
  const dataset: Record<string, string> = { colorMode: 'dark' };

  const mockWindow = {
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    },
    dispatchEvent: () => true,
  };

  const mockDocument = {
    documentElement: {
      style: {
        fontSize: '',
        setProperty: (k: string, v: string) => {
          styleProps.set(k, v);
        },
        getPropertyValue: (k: string) => styleProps.get(k) ?? '',
      },
      dataset,
      classList: {
        remove: (cls: string) => {
          classSet.delete(cls);
        },
        contains: (cls: string) => classSet.has(cls),
      },
    },
  };

  return { mockWindow, mockDocument, styleProps, classSet, dataset };
}

describe('Phase 3: UI Preferences (Low-Glare Soft Gray & Table Density)', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  let stubs: ReturnType<typeof createDomStubs>;

  beforeEach(() => {
    stubs = createDomStubs();
    Object.defineProperty(globalThis, 'window', {
      value: stubs.mockWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: stubs.mockDocument,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
  });

  it('defaults to cool surface tone and comfortable table density', () => {
    const prefs = loadUiPreferences();
    expect(prefs.surfaceTone).toBe('cool');
    expect(prefs.tableDensity).toBe('comfortable');
    expect(prefs).toEqual(DEFAULT_UI_PREFERENCES);
  });

  it('applies soft-gray low-glare surface tone, compact density, and cleans up legacy dark class', () => {
    const updated = patchUiPreferences({
      surfaceTone: 'soft-gray',
      tableDensity: 'compact',
    });

    expect(updated.surfaceTone).toBe('soft-gray');
    expect(updated.tableDensity).toBe('compact');
    expect(stubs.classSet.has('dark')).toBe(false);
    expect(stubs.dataset.colorMode).toBeUndefined();
    expect(stubs.dataset.surfaceTone).toBe('soft-gray');
    expect(stubs.dataset.tableDensity).toBe('compact');
    expect(stubs.styleProps.get('--app-bg')).toBe('#e2e8f0');

    const reloaded = loadUiPreferences();
    expect(reloaded.surfaceTone).toBe('soft-gray');
    expect(reloaded.tableDensity).toBe('compact');
    expect(stubs.mockWindow.localStorage.getItem(UI_PREFERENCES_STORAGE_KEY)).toBeTruthy();
  });

  it('resets cleanly back to cool surface tone and comfortable density', () => {
    patchUiPreferences({ surfaceTone: 'soft-gray', tableDensity: 'compact' });
    const reset = resetUiPreferences();
    applyUiPreferences(reset);

    expect(stubs.dataset.surfaceTone).toBe('cool');
    expect(stubs.dataset.tableDensity).toBe('comfortable');
  });
});
