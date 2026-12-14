import type { SnoozedTab } from '../types';

import { logger } from '../utils/logger';
import { calculateNextWakeTime } from '../utils/recurrence';

export function allocate(ids: Set<number>) {
  let id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  while (ids.has(id)) id += 1;
  ids.add(id);
  return id;
}

export async function schedule(tab: SnoozedTab) {
  if (tab.wakeStatus) return;
  try {
    await chrome.alarms.create(`snoozed-tab-${tab.id}`, { when: tab.wakeTime });
  } catch (error) {
    logger.error('Could not schedule wake', { error });
  }
}

// Persist an uncertain outcome before touching the browser. A worker restart
// cannot tell whether tabs.create completed, so only a user can retry it.
export async function wake(
  tabs: SnoozedTab[],
  tab: SnoozedTab,
  active?: boolean
) {
  const remaining = tabs.filter((t) => t.id !== tab.id);
  let nextTab: SnoozedTab | undefined;
  const occurrence = { ...tab };
  if (tab.isRecurring && tab.recurrencePattern) {
    const next = await calculateNextWakeTime(
      tab.recurrencePattern,
      new Date(Math.max(Date.now(), tab.wakeTime + 1))
    );
    if (next) {
      nextTab = {
        ...tab,
        id: allocate(new Set(tabs.map((t) => t.id))),
        wakeTime: next,
      };
      remaining.push(nextTab);
    }
    delete occurrence.isRecurring;
    delete occurrence.recurrencePattern;
  }
  const pending = [
    ...remaining,
    { ...occurrence, wakeStatus: 'uncertain' as const },
  ];
  await chrome.storage.local.set({ snoozedTabs: pending });
  try {
    await chrome.alarms.clear(`snoozed-tab-${tab.id}`);
  } catch (error) {
    logger.warn('Could not clear wake alarm', { error });
  }

  if (nextTab) await schedule(nextTab);
  let opened = false;
  try {
    if (!tab.url) throw new Error('Missing URL');
    await chrome.tabs.create(
      active === undefined ? { url: tab.url } : { url: tab.url, active }
    );
    opened = true;
  } catch (error) {
    logger.error('Could not open snooze', { error });
  }
  if (!opened) remaining.push({ ...occurrence, wakeStatus: 'failed' });
  await chrome.storage.local.set({ snoozedTabs: remaining });
  return { tabs: remaining, opened };
}
