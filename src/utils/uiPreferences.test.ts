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
  const classSet = new Set<string>();
  const dataset: Record<string, string> = {};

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
        toggle: (cls: string, force?: boolean) => {
          if (force === undefined) {
            if (classSet.has(cls)) classSet.delete(cls);
            else classSet.add(cls);
          } else if (force) {
            classSet.add(cls);
          } else {
            classSet.delete(cls);
          }
          return classSet.has(cls);
        },
        contains: (cls: string) => classSet.has(cls),
      },
    },
  };

  return { mockWindow, mockDocument, styleProps, classSet, dataset };
}

describe('Phase 3: UI Preferences (Dark Low-Glare & Table Density)', () => {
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

  it('defaults to light mode and comfortable table density', () => {
    const prefs = loadUiPreferences();
    expect(prefs.colorMode).toBe('light');
    expect(prefs.tableDensity).toBe('comfortable');
    expect(prefs).toEqual(DEFAULT_UI_PREFERENCES);
  });

  it('applies dark low-glare mode and compact density to documentElement', () => {
    const updated = patchUiPreferences({
      colorMode: 'dark',
      tableDensity: 'compact',
    });

    expect(updated.colorMode).toBe('dark');
    expect(updated.tableDensity).toBe('compact');
    expect(stubs.classSet.has('dark')).toBe(true);
    expect(stubs.dataset.colorMode).toBe('dark');
    expect(stubs.dataset.tableDensity).toBe('compact');
    expect(stubs.styleProps.get('--app-bg')).toBe('#0f172a');

    // Persists across reload
    const reloaded = loadUiPreferences();
    expect(reloaded.colorMode).toBe('dark');
    expect(reloaded.tableDensity).toBe('compact');
    expect(stubs.mockWindow.localStorage.getItem(UI_PREFERENCES_STORAGE_KEY)).toBeTruthy();
  });

  it('resets cleanly back to light mode and comfortable density', () => {
    patchUiPreferences({ colorMode: 'dark', tableDensity: 'compact' });
    const reset = resetUiPreferences();
    applyUiPreferences(reset);

    expect(stubs.classSet.has('dark')).toBe(false);
    expect(stubs.dataset.colorMode).toBe('light');
    expect(stubs.dataset.tableDensity).toBe('comfortable');
  });
});
