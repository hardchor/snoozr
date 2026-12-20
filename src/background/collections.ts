import type { Collection, SnoozeSource, TabLayout } from '../types';

import { logger } from '../utils/logger';

export async function checkCollection(
  scope: Collection,
  entries: SnoozeSource[]
) {
  const pages = (await chrome.tabs.query({ windowId: scope.windowId })).filter(
    (t) => scope.groupId === undefined || t.groupId === scope.groupId
  );
  if (
    pages.length !== entries.length ||
    pages.some(
      (page, i) =>
        page.id !== entries[i].source ||
        page.url !== entries[i].tab.url ||
        page.incognito
    )
  )
    throw new Error('Tabs changed or unavailable. Open Snoozr again.');
}

export async function captureLayout(
  scope: Collection,
  pages: chrome.tabs.Tab[],
  entries: SnoozeSource[]
) {
  await checkCollection(scope, entries);
  const batch = crypto.randomUUID();
  const ids = [...new Set(pages.map((t) => t.groupId).filter((id) => id >= 0))];
  const groups = await Promise.all(ids.map((id) => chrome.tabGroups.get(id)));
  return pages.map((page): TabLayout => {
    const group = groups.find((g) => g.id === page.groupId);
    return {
      batch,
      window: scope.groupId === undefined,
      index: page.index,
      pinned: page.pinned,
      ...(group && {
        group: {
          id: group.id,
          title: group.title,
          color: group.color,
          collapsed: group.collapsed,
        },
      }),
    };
  });
}

// One instance per serialized wake pass. Never reuse live Chrome IDs after restart.
export default class RestoreCollections {
  private windows = new Map<string, number>();

  private groups = new Map<string, number>();

  async open(layout: TabLayout, url: string, wakeTime: number) {
    const key = `${layout.batch}:${wakeTime}`;
    let windowId = this.windows.get(key);
    let page: chrome.tabs.Tab | undefined;
    if (layout.window && windowId === undefined) {
      const win = await chrome.windows.create({ url, focused: false });
      if (!win) throw new Error('Window unavailable');
      windowId = win.id;
      page = win.tabs?.[0];
    } else {
      page = await chrome.tabs.create({
        url,
        active: false,
        ...(windowId !== undefined && { windowId }),
        ...(layout.pinned && { pinned: true }),
      });
      windowId = page.windowId;
    }
    if (windowId !== undefined) this.windows.set(key, windowId);
    // The URL already opened. A cosmetic failure must not schedule a duplicate.
    try {
      if (page?.id !== undefined) {
        if (layout.pinned && !page.pinned)
          await chrome.tabs.update(page.id, { pinned: true });
        const { group } = layout;
        if (group) {
          const groupKey = `${key}:${group.id}`;
          const existing = this.groups.get(groupKey);
          const groupId = await chrome.tabs.group({
            tabIds: page.id,
            ...(existing !== undefined
              ? { groupId: existing }
              : { createProperties: { windowId } }),
          });
          if (existing === undefined) {
            this.groups.set(groupKey, groupId);
            const { title, color, collapsed } = group;
            await chrome.tabGroups.update(groupId, { title, color, collapsed });
          }
        }
      }
    } catch {
      logger.warn('Page opened without its original layout');
    }
    return page;
  }
}
