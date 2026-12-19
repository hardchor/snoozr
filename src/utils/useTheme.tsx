import { useEffect, useState } from 'react';

type Theme = 'silk' | 'dark';

export default function useTheme() {
  const [theme, setTheme] = useState<Theme>('silk');
  useEffect(() => {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    let preference: unknown;
    let initial = true;
    function apply() {
      const value =
        preference === 'silk' || preference === 'dark'
          ? preference
          : scheme.matches
            ? 'dark'
            : 'silk';
      document.documentElement.dataset.theme = value;
      setTheme(value);
    }
    function onChange(
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) {
      if (area === 'local' && changes.theme) {
        initial = false;
        preference = changes.theme.newValue;
        apply();
      }
    }
    scheme.addEventListener('change', apply);
    chrome.storage.onChanged.addListener(onChange);
    chrome.storage.local.get('theme').then(
      (data) => {
        if (initial) {
          preference = data.theme;
          apply();
        }
      },
      () => {
        if (initial) apply();
      }
    );
    return () => {
      initial = false;
      scheme.removeEventListener('change', apply);
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);
  function toggleTheme() {
    const next = theme === 'dark' ? 'silk' : 'dark';
    document.documentElement.dataset.theme = next;
    setTheme(next);
    chrome.storage.local.set({ theme: next }).catch(() => {
      /* Keep the choice for this view. */
    });
  }
  return { theme, toggleTheme };
}
