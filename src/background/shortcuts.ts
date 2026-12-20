import { logger } from '../utils/logger';
import { calculatePresetWakeTime, getSnoozePresets } from '../utils/presets';
import { getLastSnooze, repeatTime } from '../utils/repeat';
import { getSnoozrSettings } from '../utils/settings';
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
    if (
      command !== 'repeat-last-snooze' &&
      command !== 'preset1' &&
      command !== 'preset2' &&
      command !== 'preset3'
    )
      return;
    try {
      const target = source ?? (await getActiveTab());
      await enqueue(async () => {
        const settings = await getSnoozrSettings();
        let last;
        if (command === 'repeat-last-snooze') last = await getLastSnooze();
        else {
          const id = settings[command];
          if (!id) return;
          const matches = (await getSnoozePresets()).filter((p) => p.id === id);
          if (matches.length === 1) {
            const [preset] = matches;
            last =
              preset.kind === 'relative'
                ? { delayMs: calculatePresetWakeTime(preset, settings, 0) }
                : { wakeTime: calculatePresetWakeTime(preset, settings) };
          }
        }
        const tab = await getActiveTab();
        if (
          !tab?.id ||
          tab.id !== target?.id ||
          tab.url !== target.url ||
          tab.pendingUrl
        )
          throw new Error('The active page changed.');
        const createdAt = Date.now();
        const wakeTime = repeatTime(last, createdAt, settings);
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
            ...(last &&
              'recurrencePattern' in last && {
                isRecurring: true,
                recurrencePattern: last.recurrencePattern,
              }),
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
            command === 'repeat-last-snooze'
              ? 'Could not repeat the last snooze. Open Snoozr and choose a time.'
              : 'Could not apply the preset. Check your shortcuts in Settings.',
        });
      } catch {
        logger.warn('Could not show the shortcut error');
      }
    }
  });
}
