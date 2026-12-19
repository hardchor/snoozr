import { useEffect, useState } from 'react';

import { SnoozedTab } from '../types';

export async function readTabs(): Promise<SnoozedTab[]> {
  const { snoozedTabs = [] } = await chrome.storage.local.get('snoozedTabs');
  return snoozedTabs as SnoozedTab[];
}

export function useSchedule() {
  const [tabs, setTabs] = useState<SnoozedTab[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let initial = true;
    function update(
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) {
      if (area === 'local' && changes.snoozedTabs) {
        initial = false;
        setTabs((changes.snoozedTabs.newValue ?? []) as SnoozedTab[]);
        setError(false);
      }
    }
    chrome.storage.onChanged.addListener(update);
    readTabs().then(
      (items) => {
        if (initial) setTabs(items);
      },
      () => {
        if (initial) setError(true);
      }
    );
    return () => {
      initial = false;
      chrome.storage.onChanged.removeListener(update);
    };
  }, []);
  return { tabs, error };
}

export function useMinute() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      60000 - (now % 60000)
    );
    return () => window.clearTimeout(timer);
  }, [now]);
  return now;
}
