import { useEffect } from 'react';

interface UseGlobalHotkeysOptions {
  onToggleCommandPalette: () => void;
}

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

export function useGlobalHotkeys({ onToggleCommandPalette }: UseGlobalHotkeysOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K / Cmd+K — Command Palette (works even inside inputs)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onToggleCommandPalette();
        return;
      }

      // `/` — Focus the active search input on the page when not typing and no dialog is open
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isEditableElement(e.target) &&
        !document.querySelector('[role="dialog"], [role="alertdialog"]')
      ) {
        const searchInput = document.querySelector<HTMLInputElement>(
          'main input[data-quick-search="true"], main input[type="search"], main input[placeholder*="Поиск" i], main input[placeholder*="поиск" i]'
        );
        if (searchInput && !searchInput.disabled) {
          e.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onToggleCommandPalette]);
}
