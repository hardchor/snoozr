import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SnoozedTab } from '../../types';

const page = {
  id: 8,
  active: true,
  url: 'https://trains.test/',
  title: 'Trains',
};
const now = Date.parse('2026-04-15T12:30:00Z');

describe('Repeat last snooze shortcut', () => {
  const openPicker = vi.fn();
  const remove = vi.fn();
  const query = vi.fn();
  const notify = vi.fn();
  const alarms = new Map<string, number>();
  const stored: { snoozedTabs: SnoozedTab[]; lastSnooze?: unknown } = {
    snoozedTabs: [],
  };
  let command: (name: string, tab?: typeof page) => Promise<void>;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    vi.clearAllMocks();
    query.mockResolvedValue([page]);
    alarms.clear();
    stored.snoozedTabs = [];
    stored.lastSnooze = undefined;
    const session = {};
    vi.stubGlobal('chrome', {
      commands: {
        onCommand: {
          addListener(listener: typeof command) {
            command = listener;
          },
        },
      },
      notifications: { create: notify },
      tabs: {
        query,
        get: async () => page,
        remove,
      },
      storage: {
        session: {
          get: async () => structuredClone(session),
          set: async (data: object) => Object.assign(session, data),
        },
        local: {
          get: async () => structuredClone(stored),
          set: async (data: object) =>
            Object.assign(stored, structuredClone(data)),
        },
      },
      alarms: {
        create: async (key: string, { when }: { when: number }) =>
          alarms.set(key, when),
        clear: async (key: string) => alarms.delete(key),
      },
    });
    const { registerShortcuts } = await import('../shortcuts');
    registerShortcuts((task) => task(), openPicker);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('restarts a duration on the current page without copying the previous page or note', async () => {
    stored.lastSnooze = {
      delayMs: 1_800_000,
      title: 'Another page',
      note: 'Private note',
      url: 'https://other.test/',
    };
    await command('repeat-last-snooze', page);

    const due = Date.parse('2026-04-15T13:00:00Z');
    expect(stored.snoozedTabs).toEqual([
      {
        id: expect.any(Number),
        url: page.url,
        title: page.title,
        wakeTime: due,
        createdAt: now,
      },
    ]);
    expect([...alarms]).toEqual([
      [`snoozed-tab-${stored.snoozedTabs[0].id}`, due],
    ]);
    expect(remove.mock.calls).toEqual([[page.id]]);
    expect(openPicker).not.toHaveBeenCalled();
  });

  it('uses the same fixed deadline when the command has no tab argument', async () => {
    const wakeTime = Date.parse('2026-04-15T13:15:00Z');
    stored.lastSnooze = { wakeTime };

    await command('repeat-last-snooze');

    expect(stored.snoozedTabs).toMatchObject([{ wakeTime, url: page.url }]);
    expect([...alarms.values()]).toEqual([wakeTime]);
    expect(remove.mock.calls).toEqual([[page.id]]);
    expect(openPicker).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    null,
    { wakeTime: now },
    { wakeTime: now - 60_000 },
    { delayMs: -1 },
    { delayMs: '60000' },
    { delayMs: Number.MAX_SAFE_INTEGER },
    { wakeTime: now + 60_000, isRecurring: true },
    { wakeTime: now + 60_000, delayMs: 1_800_000 },
  ])(
    'opens the picker without closing the page for an unavailable choice: %j',
    async (choice) => {
      stored.lastSnooze = choice;
      await command('repeat-last-snooze', page);

      expect(openPicker.mock.calls).toEqual([[page.id]]);
      expect(stored.snoozedTabs).toEqual([]);
      expect(alarms.size).toBe(0);
      expect(remove).not.toHaveBeenCalled();
    }
  );

  it.each([
    [{ ...page, id: 9 }],
    [{ ...page, url: 'https://other.test/' }],
    [{ ...page, pendingUrl: 'https://other.test/' }],
    [],
  ])(
    'does not close a page if the target changes before scheduling: %j',
    async (...active) => {
      stored.lastSnooze = { delayMs: 1_800_000 };
      query.mockResolvedValue(active);
      await command('repeat-last-snooze', page);

      expect(stored.snoozedTabs).toEqual([]);
      expect(remove).not.toHaveBeenCalled();
      expect(notify).toHaveBeenCalled();
    }
  );

  it('opens the picker if the last choice cannot be read', async () => {
    vi.spyOn(chrome.storage.local, 'get').mockRejectedValueOnce(
      new Error('Unavailable')
    );

    await command('repeat-last-snooze', page);

    expect(openPicker.mock.calls).toEqual([[page.id]]);
    expect(alarms.size).toBe(0);
    expect(remove).not.toHaveBeenCalled();
  });

  it.each(['save', 'alarm'])(
    'explains %s failure and leaves the page open',
    async (failure) => {
      stored.lastSnooze = { delayMs: 1_800_000 };
      const error = new Error('Failure');
      if (failure === 'save')
        vi.spyOn(chrome.storage.local, 'set').mockRejectedValueOnce(error);
      else vi.spyOn(chrome.alarms, 'create').mockRejectedValueOnce(error);

      await command('repeat-last-snooze', page);

      expect(stored.snoozedTabs).toEqual([]);
      expect(alarms.size).toBe(0);
      expect(remove).not.toHaveBeenCalled();
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringMatching(/could not repeat/i),
        })
      );
    }
  );

  it('leaves an unsupported page open and shows the picker', async () => {
    const source = { ...page, url: 'chrome-extension://sample/options.html' };
    query.mockResolvedValue([source]);
    stored.lastSnooze = { delayMs: 1_800_000 };

    await command('repeat-last-snooze', source);

    expect(openPicker.mock.calls).toEqual([[source.id]]);
    expect(alarms.size).toBe(0);
    expect(remove).not.toHaveBeenCalled();
  });
});
