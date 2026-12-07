import { test, assert } from 'vitest';
import {
  getInitialActiveSection,
  resolveValidSection,
  VALID_SECTIONS,
} from './useAppState';

test('useAppState: VALID_SECTIONS includes all Documentation and Incoming Control routes', () => {
  for (const section of [
    'registry',
    'testing_circuits',
    'executive_docs',
    'svok',
    'laboratory',
    'project_linelist',
    'welding_tech',
    'journals',
    'readiness',
    'lrv_catalog',
    'incoming_control',
    'audit_log',
    'user_guide',
  ]) {
    assert.equal(VALID_SECTIONS.has(section), true, `Missing section ${section}`);
    assert.equal(resolveValidSection(section), section);
  }
  assert.equal(resolveValidSection('unknown_section'), null);
});

test('useAppState: getInitialActiveSection restores executive_docs, svok, and incoming_control from URL/localStorage', () => {
  const prevWindow = globalThis.window;
  const prevStorage = globalThis.localStorage;
  try {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    } as Storage;

    (globalThis as Record<string, unknown>).localStorage = mockStorage;
    (globalThis as Record<string, unknown>).window = {
      location: { search: '?tab=svok' },
    };
    assert.equal(getInitialActiveSection(), 'svok');

    (globalThis as Record<string, unknown>).window = {
      location: { search: '?tab=executive_docs' },
    };
    assert.equal(getInitialActiveSection(), 'executive_docs');

    (globalThis as Record<string, unknown>).window = {
      location: { search: '' },
    };
    store.set('zaychick_active_section', 'incoming_control');
    assert.equal(getInitialActiveSection(), 'incoming_control');
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevStorage;
  }
});
