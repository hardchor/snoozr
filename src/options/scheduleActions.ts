import { SnoozedTab } from '../types';
import { calculateNextWakeTime } from '../utils/recurrence';
import { readTabs } from '../utils/useSchedule';

export async function changeTab(
  previous: SnoozedTab,
  replacement?: SnoozedTab
) {
  const latest = await readTabs();
  const index = latest.findIndex(
    (t) =>
      t.id === previous.id &&
      t.wakeTime === previous.wakeTime &&
      t.url === previous.url &&
      t.title === previous.title &&
      t.note === previous.note
  );
  if (index < 0) throw new Error('Snooze changed');
  const alarm = 'snoozed-tab-' + previous.id;
  const changedTime = replacement && previous.wakeTime !== replacement.wakeTime;
  if (changedTime)
    await chrome.alarms.create(alarm, { when: replacement.wakeTime });
  const tabs = [...latest];
  if (replacement) tabs[index] = replacement;
  else tabs.splice(index, 1);
  try {
    await chrome.storage.local.set({ snoozedTabs: tabs });
  } catch (error) {
    if (changedTime)
      await chrome.alarms.create(alarm, { when: previous.wakeTime });
    throw error;
  }
  if (!replacement) await chrome.alarms.clear(alarm);
}

export async function wakeNow(tab: SnoozedTab) {
  if (!tab.url) throw new Error('Missing URL');
  const next =
    tab.isRecurring && tab.recurrencePattern
      ? await calculateNextWakeTime(
          tab.recurrencePattern,
          new Date(tab.wakeTime + 1)
        )
      : null;
  await chrome.tabs.create({ url: tab.url });
  await changeTab(tab, next ? { ...tab, wakeTime: next } : undefined);
}
