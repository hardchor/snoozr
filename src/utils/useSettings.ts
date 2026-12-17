import { useEffect, useState } from 'react';

import {
  DEFAULT_SETTINGS,
  getSnoozrSettings,
  setSnoozrSettings,
  SnoozrSettings,
} from './settings';

/**
 * React hook for accessing and updating Snoozr user settings.
 * Returns [settings, setPartialSettings, loading].
 * setPartialSettings accepts a partial update and persists it.
 */
const useSettings = (): [
  SnoozrSettings,
  (partial: Partial<SnoozrSettings>) => Promise<void>,
  boolean,
] => {
  const [settings, setSettings] = useState<SnoozrSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Partial<SnoozrSettings>[]>([]);

  useEffect(() => {
    let mounted = true;
    getSnoozrSettings().then((s) => {
      if (mounted) {
        setSettings(s);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function setPartialSettings(partial: Partial<SnoozrSettings>) {
    setPending((updates) => [...updates, partial]);
    try {
      await setSnoozrSettings(partial);
      setSettings((prev) => ({ ...prev, ...partial }));
    } finally {
      setPending((updates) => updates.slice(1));
    }
  }

  // A second time edit must see the pending hour or minute immediately.
  const current = pending.reduce<SnoozrSettings>(
    (value, update) => ({ ...value, ...update }),
    settings
  );
  return [current, setPartialSettings, loading];
};

export default useSettings;
