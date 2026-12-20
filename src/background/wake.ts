import type RestoreCollections from './collections';

import { HISTORY_LIMIT, ReopenedTab, SnoozedTab } from '../types';
import { logger } from '../utils/logger';
import {
  calculateNextWakeTime,
  inHourlyWindow,
  pastEnd,
} from '../utils/recurrence';
import { returnKey } from '../utils/returns';
import { SnoozrSettings } from '../utils/settings';
import { allocate, save } from './schedule';

export async function schedule(tab: SnoozedTab) {
  if (tab.wakeStatus) return;
  try {
    await chrome.alarms.create(`snoozed-tab-${tab.id}`, { when: tab.wakeTime });
  } catch (error) {
    logger.error('Could not schedule wake', { error });
  }
}

// Session context belongs to a live tab. Persistent history is a separate opt-in.
// Failure of either must never make the worker open the page again.
async function recordReturn(source: number, entry: ReopenedTab) {
  let item = entry;
  try {
    const { historyEnabled, reopenedTabs = [] } =
      await chrome.storage.local.get(['historyEnabled', 'reopenedTabs']);
    if (historyEnabled === true) {
      // A backup may contain an ID that already appears in history.
      const ids = new Set<number>(reopenedTabs.map((t: ReopenedTab) => t.id));
      if (ids.has(entry.id)) item = { ...entry, id: allocate(ids) };
      await chrome.storage.local.set({
        reopenedTabs: [item, ...reopenedTabs].slice(0, HISTORY_LIMIT),
      });
    }
  } catch {
    logger.warn('Could not add this tab to history');
  }
  try {
    await chrome.storage.session.set({ [returnKey(source)]: item });
  } catch {
    logger.warn('Could not offer Not now for this tab');
  }
}

// Persist an uncertain outcome before touching the browser. A worker restart
// cannot tell whether tabs.create completed, so only a user can retry it.
export async function wake(
  tabs: SnoozedTab[],
  tab: SnoozedTab,
  automatic?: {
    undo?: boolean;
    collections?: RestoreCollections;
    active: boolean;
    settings: SnoozrSettings;
  }
) {
  const remaining = tabs.filter((t) => t.id !== tab.id);
  let nextTab: SnoozedTab | undefined;
  let skipped = false;
  let active = automatic?.active;
  const occurrence = { ...tab };
  if (tab.isRecurring && tab.recurrencePattern) {
    const now = new Date();
    if (automatic && tab.recurrencePattern.type === 'hourly') {
      skipped = pastEnd(now, tab.recurrencePattern.endDate);
      // Even a slightly late alarm can cross the end of a workday.
      if (!inHourlyWindow(tab.recurrencePattern, now, automatic.settings))
        active = false;
    }
    const next = await calculateNextWakeTime(
      tab.recurrencePattern,
      new Date(Math.max(now.getTime(), tab.wakeTime)),
      automatic?.settings,
      tab.wakeTime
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
  const pending = skipped
    ? remaining
    : [...remaining, { ...occurrence, wakeStatus: 'uncertain' as const }];
  // A manual wake can still be cancelled. Save the next alarm before
  // retiring the current one or opening the page.
  if (nextTab && !automatic) {
    try {
      await save(pending, [nextTab], tabs);
    } catch {
      throw new Error(
        'Could not schedule the next repeat. Your original snooze is unchanged. Try again.'
      );
    }
  } else {
    await chrome.storage.local.set({ snoozedTabs: pending });
  }
  try {
    await chrome.alarms.clear(`snoozed-tab-${tab.id}`);
  } catch (error) {
    logger.warn('Could not clear wake alarm', { error });
  }

  if (nextTab && automatic) await schedule(nextTab);
  if (skipped) return { tabs: remaining, opened: false, skipped };
  let opened = false;
  let source: number | undefined;
  try {
    if (!tab.url) throw new Error('Missing URL');
    const page =
      tab.layout && automatic?.collections
        ? await automatic.collections.open(tab.layout, tab.url, tab.wakeTime)
        : await chrome.tabs.create(
            active === undefined ? { url: tab.url } : { url: tab.url, active }
          );
    opened = true;
    source = page?.id;
  } catch (error) {
    logger.error('Could not open snooze', { error });
  }
  if (!opened) remaining.push({ ...occurrence, wakeStatus: 'failed' });
  await chrome.storage.local.set({ snoozedTabs: remaining });
  if (!automatic?.undo && opened && source !== undefined && tab.url) {
    const { id, url, title, note } = tab;
    await recordReturn(source, { id, url, title, note, openedAt: Date.now() });
  }
  return { tabs: remaining, opened, skipped };
}
