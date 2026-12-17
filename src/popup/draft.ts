import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { RecurrencePattern, ReopenedTab, RepeatChoice } from '../types';
import type { SnoozePreset } from '../utils/presets';
import type { SnoozrSettings } from '../utils/settings';

import { getReturn } from '../utils/returns';
import { getCurrentTab } from '../utils/tabs';

async function getSource() {
  const activeTab = await getCurrentTab();
  const [returned, highlighted] = await Promise.all([
    activeTab ? getReturn(activeTab).catch(() => undefined) : undefined,
    activeTab?.highlighted
      ? chrome.tabs
          .query({ highlighted: true, windowId: activeTab.windowId })
          .catch(() => [])
      : [],
  ]);
  const selected = highlighted.some((tab) => tab.id === activeTab?.id)
    ? highlighted
    : [];
  return { activeTab, selected, returned };
}

export function usePopupDraft() {
  const [tabs, setTabs] = useState<Awaited<ReturnType<typeof getSource>>>();
  const [details, setDetails] = useState({ title: '', note: '' });
  const source = useRef<ReturnType<typeof getSource> | null>(null);
  useEffect(() => {
    // Reading the context-menu tab consumes its ID. Reuse the lookup in StrictMode.
    source.current ??= getSource();
    source.current.then(setTabs);
  }, []);
  return { ...tabs, loading: !tabs, details, setDetails };
}

export type SnoozePlan = RepeatChoice & {
  recurrencePattern?: RecurrencePattern;
  repeatLast?: boolean;
};

interface PopupState {
  settings: SnoozrSettings;
  presets: SnoozePreset[];
  busy: boolean;
  postpone?: () => void;
  returned?: ReopenedTab;
  snooze: (plan: SnoozePlan) => void;
}

export const PopupContext = createContext<PopupState | null>(null);
export function usePopup() {
  const state = useContext(PopupContext);
  if (!state) throw new Error('Missing popup context');
  return state;
}
