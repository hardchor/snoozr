import { SnoozeCommand, SnoozedTab } from '../types';
import { validTab } from '../utils/snoozes';
import { allocate, wake } from './wake';

async function save(
  tabs: SnoozedTab[],
  changes: SnoozedTab[],
  previous: SnoozedTab[]
) {
  const attempted: SnoozedTab[] = [];
  try {
    // Schedule before committing. Alarm callbacks run behind this command.
    await changes.reduce(async (pending, tab) => {
      await pending;
      if (tab.wakeStatus) return;
      attempted.push(tab);
      await chrome.alarms.create(`snoozed-tab-${tab.id}`, {
        when: tab.wakeTime,
      });
    }, Promise.resolve());
    await chrome.storage.local.set({ snoozedTabs: tabs });
  } catch (error) {
    await Promise.allSettled(
      attempted.map(async (tab) => {
        const old = previous.find((t) => t.id === tab.id);
        const name = `snoozed-tab-${tab.id}`;
        if (old) await chrome.alarms.create(name, { when: old.wakeTime });
        else await chrome.alarms.clear(name);
      })
    );
    throw error;
  }
}

export default async function applyCommand(command: SnoozeCommand) {
  const { snoozedTabs: tabs = [] } = (await chrome.storage.local.get(
    'snoozedTabs'
  )) as { snoozedTabs?: SnoozedTab[] };
  if (command.type === 'create' || command.type === 'edit') {
    const { wakeTime } = command.type === 'create' ? command.tab : command;
    if (
      !Number.isFinite(wakeTime) ||
      wakeTime <= Date.now() ||
      Number.isNaN(new Date(wakeTime).getTime())
    )
      throw new Error('Choose a valid future time.');
  }
  const ids = new Set(tabs.map((t) => t.id));
  if (command.type === 'create') {
    const tab = { ...command.tab, id: allocate(ids) };
    if (!tab.url) throw new Error('This page has no URL.');
    await save([...tabs, tab], [tab], tabs);
    await chrome.tabs.remove(command.source);
    return;
  }
  if (command.type === 'merge' || command.type === 'replace') {
    if (!command.tabs.length || !command.tabs.every(validTab))
      throw new Error('Invalid import.');
    const added = command.tabs.map((tab) => {
      if (ids.has(tab.id)) return { ...tab, id: allocate(ids) };
      ids.add(tab.id);
      return tab;
    });
    const replace = command.type === 'replace';
    await save(replace ? added : [...tabs, ...added], added, tabs);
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
    await save(
      tabs.map((t) => (t.id === current.id ? updated : t)),
      [updated],
      tabs
    );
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
