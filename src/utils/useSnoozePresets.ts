import { useEffect, useState } from 'react';

import {
  DEFAULT_SNOOZE_PRESETS,
  getSnoozePresets,
  setSnoozePresets,
  SnoozePreset,
} from './presets';

const useSnoozePresets = (): [
  SnoozePreset[],
  (next: SnoozePreset[]) => Promise<void>,
  boolean,
] => {
  const [presets, setPresetsState] = useState<SnoozePreset[]>(
    DEFAULT_SNOOZE_PRESETS
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    getSnoozePresets().then((p) => {
      if (mounted) {
        setPresetsState(p);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function setPresets(next: SnoozePreset[]) {
    await setSnoozePresets(next);
    setPresetsState(next);
  }

  return [presets, setPresets, loading];
};

export default useSnoozePresets;
