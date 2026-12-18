import type { ReopenedTab } from '../types';

export function returnKey(tabId: number) {
  return `returned:${tabId}`;
}

export async function getReturn(
  tab: chrome.tabs.Tab
): Promise<ReopenedTab | undefined> {
  if (tab.id === undefined || !tab.url || !chrome.storage.session)
    return undefined;
  const key = returnKey(tab.id);
  const data = await chrome.storage.session.get(key);
  const entry: ReopenedTab | undefined = data[key];
  return entry?.url === tab.url ? entry : undefined;
}
