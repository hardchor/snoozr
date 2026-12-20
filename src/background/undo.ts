import { SnoozedTab, UndoReceipt } from '../types';
import { getSnoozrSettings } from '../utils/settings';
import RestoreCollections from './collections';
import { wake } from './wake';

export default async function undoSnooze(tabs: SnoozedTab[], token: string) {
  const { undo } = (await chrome.storage.local.get('undo')) as {
    undo?: UndoReceipt;
  };
  const group = tabs.filter((t) => undo?.ids.includes(t.id) && !t.wakeStatus);
  if (
    !undo ||
    undo.token !== token ||
    undo.expires <= Date.now() ||
    group.length !== undo.ids.length
  )
    throw Error('This snooze changed or expired.');
  const session = await chrome.storage.session.get(null);
  const collections = new RestoreCollections();
  const settings = await getSnoozrSettings();
  let current = tabs;
  let failed = false;
  await group
    .sort((a, b) => (a.layout?.index ?? 0) - (b.layout?.index ?? 0))
    .reduce(async (pending, tab) => {
      await pending;
      // A previous close may have failed. Never reopen an unchanged original twice.
      const key = Object.keys(session).find(
        (k) => k.startsWith('closing:') && session[k] === tab.id
      );
      const original =
        key &&
        (await chrome.tabs.get(Number(key.slice(8))).catch(() => undefined));
      if (
        original &&
        original.url === tab.url &&
        (!original.pendingUrl || original.pendingUrl === tab.url)
      ) {
        current = current.filter((t) => t.id !== tab.id);
        await chrome.storage.local.set({ snoozedTabs: current });
        await chrome.alarms.clear(`snoozed-tab-${tab.id}`).catch(() => false);
        return;
      }
      const result = await wake(
        current,
        { ...tab, isRecurring: false, recurrencePattern: undefined },
        { active: group.length === 1, collections, settings, undo: true }
      );
      current = result.tabs;
      if (!result.opened) failed = true;
    }, Promise.resolve());
  await chrome.storage.local.remove('undo');
  if (failed) throw Error('Some tabs could not reopen. Retry in Snoozed tabs.');
}
