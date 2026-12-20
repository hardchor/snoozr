import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { RecurrencePattern, ReopenedTab, RepeatChoice } from '../types';
import type { SnoozePreset } from '../utils/presets';
import type { SnoozrSettings } from '../utils/settings';

import { repeatTime } from '../utils/repeat';
import { getReturn } from '../utils/returns';
import { getCurrentTab } from '../utils/tabs';

async function getSource() {
  const activeTab = await getCurrentTab();
  const [returned, highlighted, windowTabs] = await Promise.all([
    activeTab ? getReturn(activeTab).catch(() => undefined) : undefined,
    activeTab?.highlighted
      ? chrome.tabs
          .query({ highlighted: true, windowId: activeTab.windowId })
          .catch(() => [])
      : [],
    activeTab
      ? chrome.tabs.query({ windowId: activeTab.windowId }).catch(() => [])
      : [],
  ]);
  const selected = highlighted.some((tab) => tab.id === activeTab?.id)
    ? highlighted
    : [];
  const groupTabs =
    activeTab && activeTab.groupId >= 0
      ? windowTabs.filter((t) => t.groupId === activeTab.groupId)
      : [];
  return { activeTab, selected, returned, windowTabs, groupTabs };
}

export function usePopupDraft() {
  const [tabs, setTabs] = useState<Awaited<ReturnType<typeof getSource>>>();
  const [details, setDetails] = useState({ title: '', note: '' });
  const source = useRef<ReturnType<typeof getSource> | null>(null);
  useEffect(() => {
    // Reuse the initial selection in StrictMode.
    source.current ??= getSource();
    source.current.then(setTabs);
  }, []);
  return { ...tabs, loading: !tabs, details, setDetails };
}

export type SnoozePlan = RepeatChoice & {
  recurrencePattern?: RecurrencePattern;
  repeatLast?: boolean;
};

export function planWake(
  plan: SnoozePlan,
  now: number,
  settings: SnoozrSettings
) {
  // Keep the confirmed calendar preview. A repeated series or a fresh
  // interval instead starts from the instant the user confirms.
  const pattern = plan.recurrencePattern;
  if (
    'wakeTime' in plan &&
    !(pattern?.type === 'hourly' && !pattern.activeHours)
  )
    return repeatTime({ wakeTime: plan.wakeTime }, now, settings);
  return repeatTime(plan, now, settings);
}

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
