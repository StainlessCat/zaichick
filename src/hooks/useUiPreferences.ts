import { useCallback, useEffect, useState } from 'react';
import {
  loadUiPreferences,
  patchUiPreferences,
  type UiPreferences,
} from '../utils/uiPreferences';

export function useUiPreferences() {
  const [prefs, setPrefs] = useState<UiPreferences>(() => loadUiPreferences());

  useEffect(() => {
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<UiPreferences>).detail;
      if (detail) {
        setPrefs(detail);
      } else {
        setPrefs(loadUiPreferences());
      }
    };
    window.addEventListener('zaychick-ui-prefs-changed', onChanged);
    return () => window.removeEventListener('zaychick-ui-prefs-changed', onChanged);
  }, []);

  const updatePref = useCallback(
    <K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) => {
      const next = patchUiPreferences({ [key]: value } as Partial<UiPreferences>);
      setPrefs(next);
    },
    []
  );

  const toggleColorMode = useCallback(() => {
    const current = loadUiPreferences();
    const next = patchUiPreferences({
      colorMode: current.colorMode === 'dark' ? 'light' : 'dark',
    });
    setPrefs(next);
  }, []);

  const toggleTableDensity = useCallback(() => {
    const current = loadUiPreferences();
    const next = patchUiPreferences({
      tableDensity: current.tableDensity === 'compact' ? 'comfortable' : 'compact',
    });
    setPrefs(next);
  }, []);

  return {
    prefs,
    updatePref,
    toggleColorMode,
    toggleTableDensity,
  };
}
