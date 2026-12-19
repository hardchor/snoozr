import { SnoozedTab } from '../types';
import { readTabs } from '../utils/useSchedule';

export async function saveSnooze(tab: SnoozedTab) {
  const tabs = await readTabs();
  if (tabs.some((t) => t.id === tab.id)) {
    throw new Error('Already scheduled');
  }
  const alarm = 'snoozed-tab-' + tab.id;
  await chrome.alarms.create(alarm, { when: tab.wakeTime });
  try {
    await chrome.storage.local.set({ snoozedTabs: [...tabs, tab] });
  } catch (error) {
    await chrome.alarms.clear(alarm);
    throw error;
  }
}
