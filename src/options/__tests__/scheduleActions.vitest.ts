import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveSnooze } from '../../popup/save';
import { SnoozedTab } from '../../types';
import { changeTab, wakeNow } from '../scheduleActions';

const first = {
  id: 1,
  title: 'One',
  url: 'https://one.test',
  createdAt: 100,
  wakeTime: 20000,
};
const another = { ...first, id: 2, title: 'Two' };
let tabs: SnoozedTab[];
let alarms: Map<string, number>;
const persist = vi.fn(async (data: { snoozedTabs: SnoozedTab[] }) => {
  tabs = data.snoozedTabs;
});

beforeEach(() => {
  tabs = [first, another];
  alarms = new Map(tabs.map((t) => ['snoozed-tab-' + t.id, t.wakeTime]));
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async () => ({ snoozedTabs: tabs }), set: persist },
    },
    alarms: {
      create: async (name: string, { when }: { when: number }) => {
        alarms.set(name, when);
      },
      clear: async (name: string) => alarms.delete(name),
    },
    tabs: { create: vi.fn().mockResolvedValue({}) },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('schedule changes', () => {
  it('removes just the targeted snooze when another was added in the meantime', async () => {
    await changeTab(first);
    expect(tabs).toEqual([another]);
    expect([...alarms]).toEqual([['snoozed-tab-2', another.wakeTime]]);
  });
  it('rejects stale changes after another view reschedules the same tab', async () => {
    const later = { ...first, wakeTime: 50000 };
    await changeTab(first, later);
    await expect(changeTab(first)).rejects.toThrow();
    expect(tabs).toEqual([later, another]);
    expect(alarms.get('snoozed-tab-1')).toBe(later.wakeTime);
  });
  it('restores the previous alarm if an edit cannot be saved', async () => {
    persist.mockRejectedValueOnce(new Error('storage'));
    await expect(
      changeTab(first, { ...first, wakeTime: 50000 })
    ).rejects.toThrow();
    expect(tabs[0]).toEqual(first);
    expect(alarms.get('snoozed-tab-1')).toBe(first.wakeTime);
  });
  it('does not drop the snooze on an unsuccessful wake', async () => {
    vi.mocked(chrome.tabs.create).mockRejectedValueOnce(new Error('closed'));
    await expect(wakeNow(first)).rejects.toThrow();
    expect(tabs).toEqual([first, another]);
    expect(alarms.get('snoozed-tab-1')).toBe(first.wakeTime);
  });
  it('cleans up a new alarm if Chrome rejects the new record', async () => {
    persist.mockRejectedValueOnce(new Error('full'));
    await expect(saveSnooze({ ...first, id: 3 })).rejects.toThrow();
    expect(tabs).toEqual([first, another]);
    expect(alarms.size).toBe(2);
  });
});
