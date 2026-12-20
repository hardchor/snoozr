import type {
  Collection,
  ReopenedTab,
  RepeatChoice,
  SnoozedTab,
  SnoozeSource,
} from '../types';

import { NEXT_STARTUP, UndoReceipt } from '../types';
import { hourlyError } from '../utils/recurrence';
import { isSnoozableUrl } from '../utils/snoozes';
import { captureLayout, checkCollection } from './collections';

export function allocate(ids: Set<number>) {
  let id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  while (ids.has(id)) id += 1;
  ids.add(id);
  return id;
}

export async function save(
  tabs: SnoozedTab[],
  changes: SnoozedTab[],
  previous: SnoozedTab[],
  metadata: {
    undo?: UndoReceipt | null;
    lastSnooze?: RepeatChoice | null;
    reopenedTabs?: ReopenedTab[];
  } = {}
) {
  const attempted: SnoozedTab[] = [];
  try {
    // Schedule before committing. Alarm callbacks run behind this command.
    await changes.reduce(async (pending, tab) => {
      await pending;
      if (tab.wakeStatus || tab.wakeTime === NEXT_STARTUP) return;
      attempted.push(tab);
      await chrome.alarms.create(`snoozed-tab-${tab.id}`, {
        when: tab.wakeTime,
      });
    }, Promise.resolve());
    await chrome.storage.local.set({ snoozedTabs: tabs, ...metadata });
  } catch (error) {
    await Promise.allSettled(
      attempted.map(async (tab) => {
        const old = previous.find((t) => t.id === tab.id);
        const name = `snoozed-tab-${tab.id}`;
        if (old && old.wakeTime !== NEXT_STARTUP && !old.wakeStatus)
          await chrome.alarms.create(name, { when: old.wakeTime });
        else await chrome.alarms.clear(name);
      })
    );
    throw error;
  }
}

async function checkPage(source: number, url?: string) {
  const page = await chrome.tabs.get(source);
  if (
    !isSnoozableUrl(url) ||
    page.url !== url ||
    (page.pendingUrl && page.pendingUrl !== url)
  )
    throw new Error('This page changed. Open Snoozr again to choose a time.');
  return page;
}

export function requireValidHourly(tab: SnoozeSource['tab']) {
  const pattern = tab.recurrencePattern;
  if (tab.wakeTime === NEXT_STARTUP && (pattern || tab.isRecurring))
    throw new Error('Choose a time for recurring snoozes.');
  if (pattern?.type === 'hourly' && (!tab.isRecurring || hourlyError(pattern)))
    throw new Error('Invalid hourly schedule.');
}

export function requireFuture(wakeTime: number) {
  if (
    !Number.isFinite(wakeTime) ||
    wakeTime <= Date.now() ||
    Number.isNaN(new Date(wakeTime).getTime())
  )
    throw new Error('Choose a valid future time.');
}

async function closeSaved(entries: SnoozeSource[], scope?: Collection) {
  const unchanged = scope
    ? await checkCollection(scope, entries).then(
        () => true,
        () => false
      )
    : true;
  const results = await Promise.allSettled(
    entries.map(async ({ source, tab }) => {
      if (!unchanged) throw new Error('Collection changed');
      const page = await checkPage(source, tab.url);
      if (
        scope &&
        (page.windowId !== scope.windowId ||
          (scope.groupId !== undefined && page.groupId !== scope.groupId))
      )
        throw new Error('Tab moved');
      await chrome.tabs.remove(source);
    })
  );
  const failed = results.filter(
    (result) => result.status === 'rejected'
  ).length;
  if (!failed) return;
  try {
    await chrome.notifications.create({
      type: 'basic',
      title: 'Snoozr',
      iconUrl: 'icons/icon128.png',
      message:
        entries.length === 1
          ? 'Reminder saved. The original tab is still open. You can close it yourself.'
          : `${entries.length} reminders saved. ${failed} ${failed === 1 ? 'tab is' : 'tabs are'} still open.`,
    });
  } catch {
    /* Notification delivery must never undo a saved snooze. */
  }
}

function sameChoice(
  saved: SnoozedTab,
  tab: SnoozeSource['tab'],
  delayMs?: number
) {
  const prior = saved.recurrencePattern;
  const next = tab.recurrencePattern;
  if (
    saved.title !== tab.title ||
    saved.note !== tab.note ||
    Boolean(saved.isRecurring) !== Boolean(tab.isRecurring) ||
    prior?.type !== next?.type ||
    prior?.endDate !== next?.endDate
  )
    return false;
  if (prior?.type === 'hourly' || next?.type === 'hourly') {
    return (
      prior?.type === 'hourly' &&
      next?.type === 'hourly' &&
      prior.intervalHours === next.intervalHours &&
      Boolean(prior.weekdaysOnly) === Boolean(next.weekdaysOnly) &&
      prior.activeHours?.start === next.activeHours?.start &&
      prior.activeHours?.end === next.activeHours?.end &&
      (!prior.activeHours || saved.wakeTime === tab.wakeTime)
    );
  }
  // A relative preset gets a new wake time on every click.
  return (
    (saved.wakeTime === tab.wakeTime ||
      saved.wakeTime - saved.createdAt === delayMs) &&
    prior?.time === next?.time &&
    prior?.dayOfMonth === next?.dayOfMonth &&
    prior?.daysOfWeek?.join() === next?.daysOfWeek?.join()
  );
}

export async function snoozePages(
  tabs: SnoozedTab[],
  entries: SnoozeSource[],
  delayMs?: number,
  reopenedTabs?: ReopenedTab[],
  scope?: Collection
) {
  if (
    !entries.length ||
    new Set(entries.map((e) => e.source)).size !== entries.length
  )
    throw new Error('Choose the tabs to snooze again.');
  const first = entries[0].tab;
  entries.forEach(({ tab }) => requireValidHourly(tab));
  requireFuture(first.wakeTime);
  const pages = await Promise.all(
    entries.map(({ source, tab }) => checkPage(source, tab.url))
  );
  if (
    entries.length > 1 &&
    pages.some(
      (page, i) =>
        (!scope && !page.highlighted) ||
        page.windowId !== pages[0].windowId ||
        entries[i].tab.wakeTime !== first.wakeTime
    )
  )
    throw new Error(
      'The selection changed. Open Snoozr again to confirm your tabs.'
    );

  const layouts = scope
    ? await captureLayout(scope, pages, entries)
    : undefined;
  // A tab may still be open if closing it failed after the last save.
  // Match its session receipt to a live reminder, never just the URL.
  const keys = entries.map(({ source }) => `closing:${source}`);
  const previous = await chrome.storage.session.get(keys);
  const now = Date.now();
  const byId = new Map(tabs.map((t) => [t.id, t]));
  const ids = new Set(byId.keys());
  const receipts: Record<string, number> = {};
  const added: SnoozedTab[] = [];
  entries.forEach(({ tab }, i) => {
    const key = keys[i];
    const saved = byId.get(previous[key]);
    if (
      saved &&
      saved.url === tab.url &&
      !saved.wakeStatus &&
      saved.wakeTime > now
    ) {
      if (!sameChoice(saved, tab, delayMs))
        throw new Error(
          'A tab is already snoozed with different details. Edit it in Snoozed tabs.'
        );
      return;
    }
    const id = allocate(ids);
    receipts[key] = id;
    added.push({ ...tab, id, ...(layouts && { layout: layouts[i] }) });
  });
  if (added.length) {
    let lastSnooze: RepeatChoice | null = { wakeTime: first.wakeTime };
    if (first.isRecurring)
      lastSnooze = first.recurrencePattern
        ? { recurrencePattern: first.recurrencePattern }
        : null;
    else if (delayMs) lastSnooze = { delayMs };
    try {
      // A staged receipt counts only if the matching save also commits.
      await chrome.storage.session.set(receipts);
      await save([...tabs, ...added], added, tabs, {
        lastSnooze,
        undo: {
          token: crypto.randomUUID(),
          expires: now + 60000,
          ids: added.map((t) => t.id),
        },
        ...(reopenedTabs && { reopenedTabs }),
      });
    } catch {
      throw new Error(
        entries.length === 1
          ? 'Could not snooze this tab. It’s still open. Try again.'
          : 'Could not snooze these tabs. They’re still open. Try again.'
      );
    }
  }
  await closeSaved(entries, scope);
}
