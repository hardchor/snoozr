import { NEXT_STARTUP, SnoozedTab } from '../types';
import { logger, setDebugLoggingPreference } from '../utils/logger';
import { returnKey } from '../utils/returns';
import { getSnoozrSettings } from '../utils/settings';
import RestoreCollections from './collections';
import applyCommand from './commands';
import { registerShortcuts } from './shortcuts';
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

chrome.runtime.onStartup.addListener(() => {
  setupContextMenu();
});

async function openSnoozrPopup(sourceTabId?: number): Promise<void> {
  // Prefer opening the action popup (Chrome), fall back to a small window (Vivaldi/others)
  if (typeof chrome.action?.openPopup === 'function') {
    try {
      await chrome.action.openPopup();
      return;
    } catch {
      // The standalone window below can still target the original page.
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

registerShortcuts(addTaskToQueue, openSnoozrPopup);

chrome.tabs.onRemoved?.addListener((id) =>
  addTaskToQueue(() =>
    chrome.storage.session.remove([returnKey(id), `closing:${id}`])
  ).catch(() => logger.warn('Could not clear closed tab context'))
);

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'snoozr' && tab?.id) {
    await openSnoozrPopup(tab.id);
  }
});

// Allow ordinary alarm delivery jitter. Startup always catches up quietly.
const lateAfterMs = 60_000;

async function repair(tabs: SnoozedTab[]) {
  if (!tabs.length) return;
  const existing = await chrome.alarms.getAll().catch((error) => {
    logger.warn('Rebuilding alarms after lookup failed', { error });
    return [];
  });
  const times = new Map(
    existing.map((alarm) => [alarm.name, alarm.scheduledTime])
  );
  await Promise.all(
    tabs
      .filter((tab) => times.get(`snoozed-tab-${tab.id}`) !== tab.wakeTime)
      .map(schedule)
  );
}

type Trigger = 'startup' | number | 'activity' | undefined;
async function processWakes(id?: Trigger) {
  const data = await chrome.storage.local.get('snoozedTabs');
  let tabs: SnoozedTab[] = data.snoozedTabs || [];
  const now = Date.now();
  // Persist the handoff even if the first normal window hasn't opened yet.
  if (
    id === 'startup' &&
    tabs.some((t) => !t.wakeStatus && t.wakeTime === NEXT_STARTUP)
  ) {
    tabs = tabs.map((t) =>
      !t.wakeStatus && t.wakeTime === NEXT_STARTUP ? { ...t, wakeTime: now } : t
    );
    await chrome.storage.local.set({ snoozedTabs: tabs });
  }
  const scheduled = tabs.filter(
    (t) => !t.wakeStatus && t.wakeTime !== NEXT_STARTUP
  );
  const cutoff = id === 'activity' ? now - lateAfterMs : now;
  const due = scheduled.filter((t) => t.wakeTime <= cutoff);
  if (due.length)
    logger.debug('Processing due snoozes', {
      trigger: typeof id === 'number' ? 'alarm' : id || 'startup/window',
      count: due.length,
    });
  const unique = Array.from(new Map(due.map((t) => [t.id, t])).values());
  if (id === undefined || id === 'startup')
    await repair(scheduled.filter((t) => t.wakeTime > now));
  if (!unique.length) return;
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  if (!windows.length) return;
  const settings = await getSnoozrSettings();
  const catchUp =
    unique.length > 1 ||
    id !== unique[0].id ||
    now - unique[0].wakeTime >= lateAfterMs;
  const attempted: SnoozedTab[] = [];
  let opened = 0;
  const notes: string[] = [];
  const collections = new RestoreCollections();
  unique.sort((a, b) => (a.layout?.index ?? 0) - (b.layout?.index ?? 0));
  await unique.reduce(async (pending, tab) => {
    await pending;
    const result = await wake(tabs, tab, {
      collections,
      active: !catchUp && !settings.openInBg,
      settings,
    });
    tabs = result.tabs;
    if (result.skipped) return;
    attempted.push(tab);
    if (result.opened) {
      opened += 1;
      if (tab.note)
        notes.push(`${tab.title?.slice(0, 40) || 'Tab'}: ${tab.note}`);
    }
  }, Promise.resolve());
  const [first] = attempted;
  const failed = attempted.length - opened;
  logger.debug('Wake results', {
    opened,
    failed,
    skipped: unique.length - attempted.length,
  });
  if (!first || (!opened && attempted.length === 1)) return;
  const note = first.note ? `\nNote: ${first.note.slice(0, 180)}` : '';
  const summary = `${opened} opened${failed ? `, ${failed} ${failed === 1 ? 'needs' : 'need'} attention` : ''}.`;
  const message =
    attempted.length > 1
      ? [summary, ...notes].join('\n').slice(0, 240)
      : `Your ${first.isRecurring ? 'recurring' : 'snoozed'} tab "${first.title}" is now open.${note}`;
  try {
    await chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: attempted.length > 1 ? 'Snoozr' : 'Tab Awakened!',
      message,
    });
  } catch (error) {
    logger.warn('Could not show notification', { error });
  }
}

function enqueueWakes(id?: Trigger) {
  return addTaskToQueue(() => processWakes(id)).catch((error) =>
    logger.error('Wake processing failed', { error })
  );
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith('snoozed-tab-')) {
    logger.debug('Snooze alarm received', {
      delayMs: Date.now() - alarm.scheduledTime,
    });
    enqueueWakes(Number(alarm.name.slice('snoozed-tab-'.length)));
  }
});
chrome.runtime.onStartup.addListener(() => enqueueWakes('startup'));

chrome.windows.onCreated.addListener((win) =>
  win.type === 'normal' ? enqueueWakes() : undefined
);

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenu();
  return enqueueWakes();
});

// A worker can start for an on-time alarm. Repair missing timers here
// without consuming that event or overriding its foreground preference.
addTaskToQueue(async () => {
  const { snoozedTabs = [] } = await chrome.storage.local.get('snoozedTabs');
  await repair(
    snoozedTabs.filter(
      (tab: SnoozedTab) => !tab.wakeStatus && tab.wakeTime !== NEXT_STARTUP
    )
  );
}).catch((error) => logger.error('Alarm repair failed', { error }));

// Some Chromium profiles miss alarms while the browser is running.
// Leave on-time preferences to the alarm. Do not poll or read page details.
let lastActivityCheck = 0;
function checkMissedAlarms() {
  const now = Date.now();
  if (now >= lastActivityCheck && now - lastActivityCheck < 30000)
    return undefined;
  lastActivityCheck = now;
  return enqueueWakes('activity');
}
chrome.tabs.onActivated.addListener(checkMissedAlarms);
chrome.windows.onFocusChanged.addListener((id) =>
  id >= 0 ? checkMissedAlarms() : undefined
);
