import { logger } from '../utils/logger';
import { getLastSnooze, repeatTime } from '../utils/repeat';
import { isSnoozableUrl } from '../utils/snoozes';
import applyCommand from './commands';

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  return tab;
}

// eslint-disable-next-line import/prefer-default-export
export function registerShortcuts(
  enqueue: (task: () => Promise<void>) => Promise<void>,
  openPicker: (source?: number) => Promise<void>
) {
  chrome.commands?.onCommand.addListener(async (command, source) => {
    if (command !== 'repeat-last-snooze') return;
    try {
      const target = source ?? (await getActiveTab());
      await enqueue(async () => {
        const last = await getLastSnooze();
        const tab = await getActiveTab();
        if (
          !tab?.id ||
          tab.id !== target?.id ||
          tab.url !== target.url ||
          tab.pendingUrl
        )
          throw new Error('The active page changed.');
        const createdAt = Date.now();
        const wakeTime = repeatTime(last, createdAt);
        if (!wakeTime || !isSnoozableUrl(tab.url)) {
          await openPicker(tab.id);
          return;
        }
        await applyCommand({
          type: 'create',
          source: tab.id,
          delayMs: last && 'delayMs' in last ? last.delayMs : undefined,
          tab: {
            url: tab.url,
            title: tab.title,
            favicon: tab.favIconUrl,
            createdAt,
            wakeTime,
          },
        });
      });
    } catch {
      try {
        await chrome.notifications.create({
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: 'Snoozr',
          message:
            'Could not repeat the last snooze. Open Snoozr and choose a time.',
        });
      } catch {
        logger.warn('Could not show the shortcut error');
      }
    }
  });
}
