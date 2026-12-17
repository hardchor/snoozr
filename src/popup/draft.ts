import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { RecurrencePattern } from '../types';
import type { SnoozePreset } from '../utils/presets';
import type { SnoozrSettings } from '../utils/settings';

import { getCurrentTab } from '../utils/tabs';

export function usePopupDraft() {
  const [activeTab, setActiveTab] = useState<chrome.tabs.Tab | null>(null);
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState({ title: '', note: '' });
  const source = useRef<ReturnType<typeof getCurrentTab> | null>(null);
  useEffect(() => {
    // Reading the context-menu tab consumes its ID. Reuse the lookup in StrictMode.
    source.current ??= getCurrentTab();
    source.current.then((tab) => {
      setActiveTab(tab);
      setLoading(false);
    });
  }, []);
  return { activeTab, loading, details, setDetails };
}

interface PopupState {
  settings: SnoozrSettings;
  presets: SnoozePreset[];
  busy: boolean;
  snooze: (when: number, repeat?: RecurrencePattern) => Promise<void>;
}

export const PopupContext = createContext<PopupState | null>(null);
export function usePopup() {
  const state = useContext(PopupContext);
  if (!state) throw new Error('Missing popup context');
  return state;
}
