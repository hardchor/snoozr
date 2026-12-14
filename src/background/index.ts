import { SnoozedTab } from '../types';
import { logger, setDebugLoggingPreference } from '../utils/logger';
import { getSnoozrSettings } from '../utils/settings';
import applyCommand from './commands';
import { schedule, wake } from './wake';

// For easier debugging from the service worker console:
// eslint-disable-next-line no-restricted-globals
if (typeof self !== 'undefined') {
  // eslint-disable-next-line no-restricted-globals, @typescript-eslint/no-explicit-any
  (self as any).setSnoozrDebugLogging = setDebugLoggingPreference;
}

// Task Queue for serializing storage operations
let queue = Promise.resolve();

function addTaskToQueue(task: () => Promise<void>) {
  const result = queue.then(task);
  // One failure must not block later events. The caller handles the error.
  queue = result.catch(() => undefined);
  return result;
}

// Function to create or update the context menu
function setupContextMenu() {
  chrome.contextMenus.create(
    {
      id: 'snoozr',
      title: 'Snooze this tab',
      contexts: ['page'],
    },
    () => {
      const error = chrome.runtime.lastError?.message;
      if (error && !error.includes('Cannot create item with duplicate id')) {
        logger.error('Failed to create context menu', {
          error,
        });
      }
    }
  );
}

// Initialize extension when installed or updated
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (!message?.snooze) return false;
  addTaskToQueue(() => applyCommand(message.snooze)).then(
    () => reply({ ok: true }),
    (error) => reply({ ok: false, error: error.message })
  );
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenu();
});

async function openSnoozrPopup(sourceTabId?: number): Promise<void> {
  // Prefer opening the action popup (Chrome), fall back to a small window (Vivaldi/others)
  const canOpenActionPopup = Boolean(
    chrome.action && typeof chrome.action.openPopup === 'function'
  );
  if (canOpenActionPopup) {
    try {
      // Store the sourceTabId in storage so the popup can retrieve it
      // (chrome.action.openPopup doesn't support URL parameters)
      if (sourceTabId !== undefined) {
        await chrome.storage.local.set({
          contextMenuTabId: sourceTabId,
        });
      }
      await chrome.action.openPopup();
      return;
    } catch {
      // Some Chromium-based browsers (e.g., Vivaldi) may not support this
      if (chrome.runtime.lastError) {
        /* acknowledged */
      }
      // Clear the stored tabId if popup opening failed
      if (sourceTabId !== undefined) {
        await chrome.storage.local.remove('contextMenuTabId');
      }
    }
  }

  const url = chrome.runtime.getURL(
    sourceTabId
      ? `popup.html?tabId=${encodeURIComponent(String(sourceTabId))}`
      : 'popup.html'
  );
  try {
    // Create a chromeless popup window (no address bar, no toolbars)
    await chrome.windows.create({
      url,
      type: 'popup',
      width: 360,
      height: 640,
      focused: true,
      state: 'normal',
    });
  } catch {
    // As a last resort, try a normal tab
    try {
      await chrome.tabs.create({ url });
    } catch (innerErr) {
      if (chrome.runtime.lastError) {
        /* acknowledged */
      }
      logger.error('Failed to open Snoozr UI from context menu', {
        error: innerErr,
      });
    }
  }
}

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'snoozr' && tab?.id) {
    await openSnoozrPopup(tab.id);
  }
});

async function processWakes(id?: number) {
  const data = await chrome.storage.local.get('snoozedTabs');
  let tabs: SnoozedTab[] = data.snoozedTabs || [];

  const due = tabs.filter(
    (t) =>
      !t.wakeStatus &&
      (id === undefined ? t.wakeTime <= Date.now() : t.id === id)
  );
  const future = tabs.filter((t) => !t.wakeStatus && !due.includes(t));
  const settings = due.length ? await getSnoozrSettings() : undefined;
  const unique = Array.from(new Set(due.map((t) => t.id)));
  await unique.reduce(async (pending, key) => {
    await pending;
    const tab = due.find((t) => t.id === key);
    if (!tab || !settings) return;
    const result = await wake(tabs, tab, !settings.openInBg);
    tabs = result.tabs;
    if (result.opened && id !== undefined) {
      try {
        await chrome.notifications.create({
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: 'Tab Awakened!',
          message: `Your ${tab.isRecurring ? 'recurring' : 'snoozed'} tab "${tab.title}" is now open.${tab.note ? `\nNote: ${tab.note.slice(0, 180)}` : ''}`,
        });
      } catch (error) {
        logger.warn('Could not show notification', { error });
      }
    }
  }, Promise.resolve());
  if (id === undefined) await Promise.all(future.map(schedule));
}

function enqueueWakes(id?: number) {
  return addTaskToQueue(() => processWakes(id)).catch((error) =>
    logger.error('Wake processing failed', { error })
  );
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith('snoozed-tab-'))
    enqueueWakes(Number(alarm.name.slice('snoozed-tab-'.length)));
});
chrome.runtime.onStartup.addListener(() => enqueueWakes());
