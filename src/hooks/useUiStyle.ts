import { useEffect, useState } from 'react';
import { loadUiPreferences, type UiPreferences, type UiStyleMode } from '../utils/uiPreferences';

/**
 * Подписывается на текущий стиль интерфейса (classic / industrial)
 * и реактивно обновляется при изменении настроек в AppSettingsModal.
 */
export function useUiStyle(): UiStyleMode {
  const [uiStyle, setUiStyle] = useState<UiStyleMode>(() => loadUiPreferences().uiStyle);

  useEffect(() => {
    const handlePrefsChanged = (event: Event) => {
      const custom = event as CustomEvent<UiPreferences>;
      if (custom.detail?.uiStyle) {
        setUiStyle(custom.detail.uiStyle);
      } else {
        setUiStyle(loadUiPreferences().uiStyle);
      }
    };
    const handleStorage = () => {
      setUiStyle(loadUiPreferences().uiStyle);
    };
    window.addEventListener('zaychick-ui-prefs-changed', handlePrefsChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('zaychick-ui-prefs-changed', handlePrefsChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return uiStyle;
}
