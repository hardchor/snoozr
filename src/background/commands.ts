import { NEXT_STARTUP, ReopenedTab, SnoozeCommand, SnoozedTab } from '../types';
import { logger } from '../utils/logger';
import { getReturn } from '../utils/returns';
import { validTab } from '../utils/snoozes';
import {
  allocate,
  requireFuture,
  requireValidHourly,
  save,
  snoozePages,
} from './schedule';
import undoSnooze from './undo';
import { wake } from './wake';

async function readHistory(): Promise<ReopenedTab[]> {
  const { historyEnabled, reopenedTabs = [] } = await chrome.storage.local.get([
    'historyEnabled',
    'reopenedTabs',
  ]);
  return historyEnabled === true ? reopenedTabs : [];
}

export default async function applyCommand(command: SnoozeCommand) {
  if (command.type === 'setHistory' || command.type === 'clearHistory') {
    if (command.type === 'clearHistory')
      await chrome.storage.local.set({ reopenedTabs: [] });
    else if (command.enabled)
      await chrome.storage.local.set({ historyEnabled: true });
    else
      await chrome.storage.local.set({
        historyEnabled: false,
        reopenedTabs: [],
      });
    return;
  }
  const { snoozedTabs: tabs = [] } = (await chrome.storage.local.get(
    'snoozedTabs'
  )) as { snoozedTabs?: SnoozedTab[] };
  if (command.type === 'undo') {
    await undoSnooze(tabs, command.token);
    return;
  }
  if (command.type === 'create' || command.type === 'batch') {
    await snoozePages(
      tabs,
      command.type === 'create' ? [command] : command.entries,
      command.delayMs,
      undefined,
      command.type === 'batch' ? command.collection : undefined
    );
    return;
  }
  if (command.type === 'postpone') {
    const { source } = command;
    const returned = await getReturn(await chrome.tabs.get(source));
    if (!returned || returned.id !== command.id)
      throw new Error('This is no longer the page Snoozr opened.');
    const { title, url, note } = returned;
    const createdAt = Date.now();
    const delayMs = 3600000;
    const history = await readHistory();
    const remaining = history.filter(
      (t) => t.id !== returned.id || t.openedAt !== returned.openedAt
    );
    await snoozePages(
      tabs,
      [
        {
          source,
          tab: { title, url, note, createdAt, wakeTime: createdAt + delayMs },
        },
      ],
      delayMs,
      remaining.length < history.length ? remaining : undefined
    );
    return;
  }
  if (command.type === 'edit') requireFuture(command.wakeTime);
  const ids = new Set(tabs.map((t) => t.id));
  if (command.type === 'resnooze') {
    const { wakeTime } = command;
    requireFuture(wakeTime);
    const reopenedTabs = await readHistory();
    const returned = reopenedTabs.find((t) => t.id === command.id);
    if (!returned) throw new Error('This page is no longer in history.');
    const { title, url, note } = returned;
    const tab = {
      id: allocate(ids),
      title,
      url,
      note,
      createdAt: Date.now(),
      wakeTime,
    };
    const session = await chrome.storage.session.get(null);
    const key = Object.keys(session).find(
      (k) =>
        k.startsWith('returned:') &&
        session[k].id === returned.id &&
        session[k].openedAt === returned.openedAt
    );
    // Retire Not now before committing. A crash after the save must not
    // leave another way to schedule the same occurrence.
    if (key) await chrome.storage.session.remove(key);
    try {
      await save([...tabs, tab], [tab], tabs, {
        lastSnooze: { wakeTime },
        undo: null,
        reopenedTabs: reopenedTabs.filter((t) => t.id !== command.id),
      });
    } catch (error) {
      if (key)
        await chrome.storage.session
          .set({ [key]: returned })
          .catch(() => logger.warn('Could not restore the return action'));
      throw error;
    }
    return;
  }
  if (command.type === 'merge' || command.type === 'replace') {
    if (!command.tabs.length || !command.tabs.every(validTab))
      throw new Error('Invalid import.');
    const batches = new Map<string, string>();
    const added = command.tabs.map((entry) => {
      const tab = { ...entry };
      if (entry.layout) {
        const { batch } = entry.layout;
        if (!batches.has(batch)) batches.set(batch, crypto.randomUUID());
        tab.layout = { ...entry.layout, batch: batches.get(batch)! };
      }
      if (ids.has(tab.id)) return { ...tab, id: allocate(ids) };
      ids.add(tab.id);
      return tab;
    });
    const replace = command.type === 'replace';
    await save(replace ? added : [...tabs, ...added], added, tabs, {
      undo: null,
    });
    if (replace)
      await Promise.all(
        tabs.map((tab) => chrome.alarms.clear(`snoozed-tab-${tab.id}`))
      );
    return;
  }
  const current = tabs.find((t) => t.id === command.id);
  if (!current) throw new Error('This snooze no longer exists.');
  const remaining = tabs.filter((t) => t.id !== current.id);
  if (command.type === 'edit') {
    const updated = {
      ...current,
      title: command.title || current.title,
      note: command.note,
      wakeTime: command.wakeTime,
      recurrencePattern: command.recurrencePattern,
    };
    requireValidHourly(updated);
    await save(
      tabs.map((t) => (t.id === current.id ? updated : t)),
      [updated],
      tabs,
      { undo: null }
    );
    if (updated.wakeTime === NEXT_STARTUP && current.wakeTime !== NEXT_STARTUP)
      await chrome.alarms
        .clear(`snoozed-tab-${current.id}`)
        .catch(() => logger.warn('Could not clear previous alarm'));
    return;
  }
  if (command.type === 'wake') {
    const { opened } = await wake(tabs, current);
    if (!opened)
      throw new Error(
        'Could not open this page. Retry from Manage Snoozed Tabs.'
      );
    return;
  }
  await chrome.storage.local.set({ snoozedTabs: remaining });
  await chrome.alarms.clear(`snoozed-tab-${current.id}`);
}
