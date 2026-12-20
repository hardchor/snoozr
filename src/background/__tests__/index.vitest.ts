import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { NEXT_STARTUP, SnoozedTab } from '../../types';
import { getSnoozrSettings, SnoozrSettings } from '../../utils/settings';

vi.mock('../../utils/settings', () => ({
  getSnoozrSettings: vi.fn(),
}));

type AlarmCallback = (alarm: chrome.alarms.Alarm) => Promise<void> | void;
type StartupCallback = () => Promise<void> | void;

// Mock chrome APIs
const mockTabsCreate = vi.fn();
const mockAlarmsCreate = vi.fn();
const mockAlarmsClear = vi.fn();
const mockStorageLocalGet = vi.fn();
const mockStorageLocalSet = vi.fn();
const mockNotificationsCreate = vi.fn();

const registerFocus = vi.fn();
const registerRemoved = vi.fn();
const registerActive = vi.fn();
const registerWindow = vi.fn();
const getWindows = vi.fn().mockResolvedValue([{ type: 'normal' }]);
const getAlarms = vi.fn().mockResolvedValue([]);
const registerMessage = vi.fn();
const removeSource = vi.fn();
function send(command: unknown) {
  return new Promise((resolve) => {
    registerMessage.mock.calls[0][0]({ snooze: command }, {}, resolve);
  });
}

let alarmListenerCallback: AlarmCallback | undefined;
let startupListenerCallback: StartupCallback | undefined;

global.chrome = {
  windows: {
    onFocusChanged: { addListener: registerFocus },
    getAll: getWindows,
    onCreated: { addListener: registerWindow },
  },
  alarms: {
    getAll: getAlarms,
    onAlarm: {
      addListener: vi.fn((callback: AlarmCallback) => {
        alarmListenerCallback = callback;
      }),
    },
    create: mockAlarmsCreate,
    clear: mockAlarmsClear,
  },
  runtime: {
    onMessage: { addListener: registerMessage },
    onStartup: {
      addListener: vi.fn((callback: StartupCallback) => {
        // Background registers two onStartup listeners; keep the latest (the one that wakes tabs)
        startupListenerCallback = callback;
      }),
    },
    onInstalled: {
      addListener: vi.fn(),
    },
    lastError: undefined,
  },
  storage: {
    session: {
      get: vi.fn(async () => ({})),
      set: vi.fn(async () => {}),
      remove: vi.fn(async () => {}),
    },
    local: {
      // Background code awaits these; return Promises
      get: mockStorageLocalGet,
      set: mockStorageLocalSet,
    },
    sync: {
      get: vi.fn(),
      set: vi.fn(),
    },
  },
  tabs: {
    onRemoved: { addListener: registerRemoved },
    onActivated: { addListener: registerActive },
    create: mockTabsCreate,
    remove: removeSource,
    get: vi.fn(async (id: number) => ({ id, url: 'https://b.example' })),
  },
  contextMenus: {
    create: vi.fn(),
    onClicked: {
      addListener: vi.fn(),
    },
  },
  notifications: {
    create: mockNotificationsCreate,
  },
  action: {
    openPopup: vi.fn(),
  },
} as unknown as typeof chrome;

async function importAndExecuteBackgroundScript(): Promise<void> {
  // Provide safe defaults for storage before importing modules that use it on load
  mockStorageLocalGet.mockResolvedValue({});
  mockStorageLocalSet.mockResolvedValue(undefined);
  await import('..');
  await new Promise<void>((resolve) => {
    setTimeout(() => resolve(), 0);
  });
}

describe('Background Script', () => {
  beforeAll(async () => {
    await importAndExecuteBackgroundScript();
  });

  beforeEach(() => {
    vi.mocked(getSnoozrSettings).mockReset();
    mockTabsCreate.mockReset();
    mockAlarmsCreate.mockReset();
    mockAlarmsClear.mockReset();
    mockStorageLocalGet.mockReset();
    mockStorageLocalSet.mockReset();
    mockNotificationsCreate.mockReset();
    chrome.runtime.lastError = undefined;

    mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [] });
    mockStorageLocalSet.mockResolvedValue(undefined);
  });

  describe('manager and popup', () => {
    const weekdaySettings = {
      startOfDay: '09:00',
      endOfDay: '18:00',
      startOfWeek: 1,
      startOfWeekend: 6,
      openInBg: false,
    };
    const a = { id: 42, url: 'https://a.example', createdAt: 1, wakeTime: 2 };
    const b = {
      url: 'https://b.example',
      createdAt: 1,
      wakeTime: Date.now() + 60000,
    };
    let stored: SnoozedTab[];
    beforeEach(() => {
      stored = [a];
      removeSource.mockReset();
      mockStorageLocalGet.mockImplementation(async () => ({
        snoozedTabs: structuredClone(stored),
      }));
      mockStorageLocalSet.mockImplementation(async (data) => {
        stored = structuredClone(data.snoozedTabs);
      });
      vi.mocked(getSnoozrSettings).mockResolvedValue({
        ...weekdaySettings,
        openInBg: true,
      });
    });
    it('only releases startup snoozes at profile startup, even before a window exists', async () => {
      stored = [{ ...a, wakeTime: NEXT_STARTUP }];
      const windowCreated = registerWindow.mock.calls[0][0];
      await windowCreated({ type: 'normal' });
      expect(mockAlarmsCreate).not.toHaveBeenCalled();
      expect(mockTabsCreate).not.toHaveBeenCalled();
      getWindows.mockResolvedValueOnce([]);
      await startupListenerCallback!();
      expect(stored[0].wakeTime).toBeLessThanOrEqual(Date.now());
      expect(mockTabsCreate).not.toHaveBeenCalled();
      await windowCreated({ type: 'normal' });
      await windowCreated({ type: 'normal' });
      expect(mockTabsCreate).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: a.url,
        active: false,
      });
      expect(stored).toEqual([]);
    });
    it('forgets only this tab’s session data when it closes', async () => {
      await registerRemoved.mock.calls[0][0](43);
      expect(chrome.storage.session.remove).toHaveBeenCalledWith([
        'returned:43',
        'closing:43',
      ]);
      expect(mockStorageLocalSet).not.toHaveBeenCalled();
    });

    it.each(['alarm', 'save'])(
      'keeps the source open on %s failure',
      async (failure) => {
        (failure === 'alarm'
          ? mockAlarmsCreate
          : mockStorageLocalSet
        ).mockRejectedValueOnce(new Error('failed'));
        expect(
          await send({ type: 'create', source: 42, tab: b })
        ).toMatchObject({ ok: false });
        expect(removeSource).not.toHaveBeenCalled();
        expect(stored).toEqual([a]);
      }
    );
    it('preserves new records through edit, merge and manual wake', async () => {
      await send({ type: 'create', source: 42, tab: b });
      const added = stored[1];
      await send({
        type: 'edit',
        id: 42,
        title: 'new',
        wakeTime: b.wakeTime + 1,
      });
      expect(stored).toEqual([
        { ...a, title: 'new', wakeTime: b.wakeTime + 1 },
        added,
      ]);
      await send({ type: 'merge', tabs: [a] });
      expect(new Set(stored.map((t) => t.id)).size).toBe(3);
      await send({ type: 'wake', id: 42 });
      expect(mockTabsCreate).toHaveBeenCalledWith({ url: a.url });
      expect(stored).toEqual([added, { ...a, id: expect.any(Number) }]);
    });
    it('catches up one hourly return after several missed slots and keeps the original minutes', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(2026, 11, 15, 10, 5));
        const recurrencePattern = { type: 'hourly' as const, intervalHours: 4 };
        stored = [
          {
            ...a,
            isRecurring: true,
            note: 'Read',
            recurrencePattern,
            wakeTime: new Date(2026, 11, 14, 21, 15).getTime(),
          },
        ];
        await startupListenerCallback!();
        await startupListenerCallback!();
        expect(mockTabsCreate).toHaveBeenCalledExactlyOnceWith({
          url: a.url,
          active: false,
        });
        const wakeTime = new Date(2026, 11, 15, 13, 15).getTime();
        expect(stored).toEqual([
          expect.objectContaining({
            wakeTime,
            recurrencePattern,
            note: 'Read',
          }),
        ]);
        expect(mockAlarmsCreate).toHaveBeenCalledWith(
          `snoozed-tab-${stored[0].id}`,
          { when: wakeTime }
        );
      } finally {
        vi.useRealTimers();
      }
    });
    it.each([
      ['after hours', new Date(2026, 11, 18, 18)],
      ['on Saturday', new Date(2026, 11, 19, 10)],
    ] as const)('catches up once when Chrome starts %s', async (_, time) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(time);
        vi.mocked(getSnoozrSettings).mockResolvedValue(weekdaySettings);
        const missed: SnoozedTab = {
          ...a,
          isRecurring: true,
          recurrencePattern: {
            type: 'hourly',
            intervalHours: 4,
            activeHours: { start: '09:00', end: '17:00' },
            weekdaysOnly: true,
          },
          wakeTime: new Date(2026, 11, 18, 17).getTime(),
        };
        stored = [missed];
        await startupListenerCallback!();
        await startupListenerCallback!();
        expect(mockTabsCreate).toHaveBeenCalledExactlyOnceWith({
          url: missed.url,
          active: false,
        });
        expect(mockNotificationsCreate).toHaveBeenCalledTimes(1);
        const monday = new Date(2026, 11, 21, 9).getTime();
        expect(stored).toEqual([
          { ...missed, id: expect.any(Number), wakeTime: monday },
        ]);
        expect(mockAlarmsCreate).toHaveBeenCalledWith(
          `snoozed-tab-${stored[0].id}`,
          { when: monday }
        );
        await send({ type: 'wake', id: stored[0].id });
        expect(mockTabsCreate).toHaveBeenLastCalledWith({ url: a.url });
        expect(stored[0].wakeTime).toBe(new Date(2026, 11, 21, 13).getTime());
      } finally {
        vi.useRealTimers();
      }
    });
    it('catches up in the background if Friday’s alarm wins the startup race just after midnight', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(2026, 11, 19, 0, 0, 5));
        vi.mocked(getSnoozrSettings).mockResolvedValue(weekdaySettings);
        const wakeTime = new Date(2026, 11, 18, 23, 59, 50).getTime();
        stored = [
          {
            ...a,
            isRecurring: true,
            recurrencePattern: {
              type: 'hourly',
              intervalHours: 4,
              weekdaysOnly: true,
            },
            wakeTime,
          },
        ];
        alarmListenerCallback!({
          name: 'snoozed-tab-42',
          scheduledTime: wakeTime,
        });
        await startupListenerCallback!();
        expect(mockTabsCreate).toHaveBeenCalledExactlyOnceWith({
          url: a.url,
          active: false,
        });
        expect(stored.map((t) => t.wakeTime)).toEqual([
          new Date(2026, 11, 21, 3, 59, 50).getTime(),
        ]);
      } finally {
        vi.useRealTimers();
      }
    });
    it('leaves expired hourly schedules out of a catch-up notification', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(2026, 11, 19, 10));
        stored = [
          {
            ...a,
            isRecurring: true,
            recurrencePattern: {
              type: 'hourly',
              intervalHours: 4,
              endDate: Date.UTC(2026, 11, 18),
            },
            wakeTime: new Date(2026, 11, 18, 17).getTime(),
          },
          { ...b, id: 43, title: 'Read this', wakeTime: 2 },
        ];
        await startupListenerCallback!();
        expect(mockTabsCreate).toHaveBeenCalledExactlyOnceWith({
          url: b.url,
          active: false,
        });
        expect(mockNotificationsCreate).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            message: expect.stringContaining('Read this'),
          })
        );
        expect(stored).toEqual([]);
        expect(mockAlarmsCreate).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
    it('validates both backup formats and skips malformed records', async () => {
      const { parseBackup } = await import('../../utils/snoozes');
      const entries = [
        a,
        null,
        { ...a, url: '' },
        { ...a, isRecurring: true },
        { ...a, wakeTime: '3' },
        { ...a, note: 3 },
      ];
      expect(parseBackup(entries)).toEqual({ tabs: [a], skipped: 5 });
      expect(parseBackup({ snoozedTabs: entries })).toEqual({
        tabs: [a],
        skipped: 5,
      });
    });
    it.each(['alarm', 'startup'])(
      'retains failed %s opens for explicit retry only',
      async (path) => {
        const record = { ...a, title: 'Read', note: 'check details' };
        stored = [record];
        mockTabsCreate.mockRejectedValueOnce(new Error('offline'));
        const alarm = { name: 'snoozed-tab-42', scheduledTime: 2 };
        if (path === 'alarm') alarmListenerCallback?.(alarm);
        await startupListenerCallback?.();
        alarmListenerCallback?.(alarm);
        await startupListenerCallback?.();
        expect(stored).toEqual([{ ...record, wakeStatus: 'failed' }]);
        expect(mockTabsCreate).toHaveBeenCalledTimes(1);
        expect(mockNotificationsCreate).not.toHaveBeenCalled();
        await send({ type: 'wake', id: 42 });
        expect(stored).toEqual([]);
        expect(mockTabsCreate).toHaveBeenCalledTimes(2);
      }
    );
    it('schedules the next occurrence only once when an open fails', async () => {
      stored = [
        {
          ...a,
          isRecurring: true,
          recurrencePattern: { type: 'daily', time: '09:00' },
        },
      ];
      mockTabsCreate.mockRejectedValueOnce(new Error('offline'));
      await startupListenerCallback?.();
      expect(stored).toHaveLength(2);
      const next = stored[0];
      expect(next.wakeTime).toBeGreaterThan(Date.now());
      expect(mockAlarmsCreate).toHaveBeenCalledTimes(1);
      await send({ type: 'wake', id: a.id });
      expect(stored).toEqual([next]);
    });
    it('does not replay an uncertain open if recording success fails', async () => {
      mockTabsCreate.mockImplementationOnce(async () => {
        mockStorageLocalSet.mockRejectedValueOnce(new Error('interrupted'));
      });
      await startupListenerCallback?.();
      await startupListenerCallback?.();
      expect(stored).toEqual([{ ...a, wakeStatus: 'uncertain' }]);
      expect(mockTabsCreate).toHaveBeenCalledTimes(1);
      await send({ type: 'wake', id: a.id });
      expect(stored).toEqual([]);
    });
    it('restores a window in order once with a background group and one summary', async () => {
      const create = vi.fn(async () => ({
        id: 93,
        tabs: [{ id: 80, pinned: true }],
      }));
      const group = vi.fn(async () => 23);
      const update = vi.fn(async () => undefined);
      const layout = { window: true, index: 0, batch: 'trip', pinned: true };
      const grouped = {
        ...layout,
        pinned: false,
        group: {
          id: 5,
          color: 'purple' as const,
          title: 'Prague',
          collapsed: false,
        },
      };
      stored = [
        {
          ...a,
          id: 44,
          url: 'https://third.example',
          layout: { ...grouped, index: 2 },
        },
        { ...a, layout },
        { ...a, id: 43, url: b.url, layout: { ...grouped, index: 1 } },
      ];
      const current = chrome;
      vi.stubGlobal('chrome', {
        ...current,
        windows: { ...current.windows, create },
        tabs: { ...current.tabs, group },
        tabGroups: { update },
      });
      try {
        mockTabsCreate
          .mockResolvedValueOnce({ id: 81, windowId: 93 })
          .mockResolvedValueOnce({ id: 82, windowId: 93 });
        await startupListenerCallback?.();
        await startupListenerCallback?.();
        expect(create).toHaveBeenCalledOnce();
        expect(create).toHaveBeenCalledWith({ url: a.url, focused: false });
        expect(mockTabsCreate).toHaveBeenNthCalledWith(1, {
          url: b.url,
          active: false,
          windowId: 93,
        });
        expect(group).toHaveBeenNthCalledWith(1, {
          tabIds: 81,
          createProperties: { windowId: 93 },
        });
        expect(group).toHaveBeenNthCalledWith(2, { tabIds: 82, groupId: 23 });
        expect(update).toHaveBeenCalledWith(23, {
          title: 'Prague',
          color: 'purple',
          collapsed: false,
        });
        expect(mockNotificationsCreate).toHaveBeenCalledOnce();
        expect(stored).toEqual([]);
      } finally {
        vi.unstubAllGlobals();
      }
    });
    it('opens five overdue pages once in the background with one summary even if the alarm wins', async () => {
      stored = Array.from({ length: 5 }, (_, i) => ({
        ...a,
        id: 42 + i,
        url: `https://example.org/${i}`,
      }));
      vi.mocked(getSnoozrSettings).mockResolvedValue({
        openInBg: false,
      } as SnoozrSettings);
      alarmListenerCallback?.({ name: 'snoozed-tab-42', scheduledTime: 2 });
      await startupListenerCallback?.();
      expect(mockTabsCreate).toHaveBeenCalledTimes(5);
      expect(
        mockTabsCreate.mock.calls.every(([args]) => args.active === false)
      ).toBe(true);
      expect(mockNotificationsCreate).toHaveBeenCalledTimes(1);
      expect(mockNotificationsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('5 opened'),
        })
      );
      expect(stored).toEqual([]);
    });
    it('waits for a profile window at 15:00 then opens the 10:00 occurrence only once', async () => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date(2026, 11, 14, 15));
        stored = [
          {
            ...a,
            wakeTime: new Date(2026, 11, 14, 10).getTime(),
            isRecurring: true,
            recurrencePattern: { type: 'daily', time: '10:00' },
          },
        ];
        getWindows.mockResolvedValueOnce([]);
        await startupListenerCallback?.();
        expect(mockTabsCreate).not.toHaveBeenCalled();
        await registerWindow.mock.calls[0][0]({ type: 'normal' });
        alarmListenerCallback?.({ name: 'snoozed-tab-42', scheduledTime: 2 });
        await startupListenerCallback?.();
        expect(mockTabsCreate).toHaveBeenCalledTimes(1);
        expect(stored).toEqual([
          expect.objectContaining({
            wakeTime: new Date(2026, 11, 15, 10).getTime(),
          }),
        ]);
      } finally {
        vi.useRealTimers();
      }
    });
    it('repairs missing alarms after updates but never opens a rescheduled page early', async () => {
      const future = Date.now() + 3600000;
      stored = [
        { ...a, wakeTime: future },
        { ...b, id: 101, wakeTime: future },
      ];
      getAlarms.mockResolvedValueOnce([
        { name: 'snoozed-tab-101', scheduledTime: future },
      ]);
      await vi.mocked(chrome.runtime.onInstalled.addListener).mock.calls[0][0]({
        reason: 'update',
      } as chrome.runtime.InstalledDetails);
      expect(mockAlarmsCreate).toHaveBeenCalledTimes(1);
      expect(mockAlarmsCreate).toHaveBeenCalledWith('snoozed-tab-42', {
        when: future,
      });
      alarmListenerCallback?.({ name: 'snoozed-tab-42', scheduledTime: 2 });
      await startupListenerCallback?.();
      expect(mockTabsCreate).not.toHaveBeenCalled();
    });
    it('reports partial success even if future alarm inspection fails', async () => {
      stored = [
        ...Array.from({ length: 5 }, (_, i) => ({ ...a, id: 42 + i })),
        { ...a, id: 50, wakeTime: Date.now() + 3600000 },
      ];
      getAlarms.mockRejectedValueOnce(new Error('unavailable'));
      mockTabsCreate.mockRejectedValueOnce(new Error('offline'));
      await startupListenerCallback?.();
      expect(mockNotificationsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ message: '4 opened, 1 needs attention.' })
      );
      expect(stored).toEqual([
        { ...a, id: 50, wakeTime: expect.any(Number) },
        { ...a, wakeStatus: 'failed' },
      ]);
    });
    it('recovers missing five-minute and recurring alarms on activity without duplicating manual wakes', async () => {
      vi.useFakeTimers();
      try {
        const start = new Date(2026, 11, 14, 9, 55).getTime();
        vi.setSystemTime(start);
        const wakeTime = start + 300000;
        stored = [
          { ...a, wakeTime },
          {
            ...b,
            id: 43,
            wakeTime,
            isRecurring: true,
            recurrencePattern: { type: 'daily', time: '10:00' },
          },
          { ...a, id: 44, wakeTime, url: 'https://manual.example' },
        ];
        await send({ type: 'wake', id: 44 });
        vi.setSystemTime(wakeTime + 1000);
        await registerFocus.mock.calls[0][0](-1);
        expect(mockTabsCreate).toHaveBeenCalledTimes(1);
        await registerActive.mock.calls[0][0]({ tabId: 20 });
        expect(mockTabsCreate).toHaveBeenCalledTimes(1);
        vi.setSystemTime(wakeTime + 90000);
        await registerFocus.mock.calls[0][0](7);
        expect(mockTabsCreate.mock.calls.map(([args]) => args.url)).toEqual([
          'https://manual.example',
          a.url,
          b.url,
        ]);
        expect(stored).toEqual([
          expect.objectContaining({
            id: expect.any(Number),
            wakeTime: new Date(2026, 11, 15, 10).getTime(),
          }),
        ]);
        alarmListenerCallback?.({
          name: 'snoozed-tab-42',
          scheduledTime: wakeTime,
        });
        await startupListenerCallback?.();
        expect(mockTabsCreate).toHaveBeenCalledTimes(3);
      } finally {
        vi.useRealTimers();
      }
    });
    it.each([undefined, NaN, 0, -1])(
      'rejects invalid create and edit times: %s',
      async (wakeTime) => {
        expect(
          await send({ type: 'create', source: 42, tab: { ...b, wakeTime } })
        ).toMatchObject({ ok: false });
        expect(await send({ type: 'edit', id: 42, wakeTime })).toMatchObject({
          ok: false,
        });
        expect(stored).toEqual([a]);
        expect(removeSource).not.toHaveBeenCalled();
        expect(mockAlarmsCreate).not.toHaveBeenCalled();
      }
    );
    it('includes notes for successful pages in the single catch-up summary', async () => {
      stored = [
        { ...a, note: 'not opened' },
        { ...a, id: 9, title: 'Report', note: 'Compare prices' },
      ];
      mockTabsCreate.mockRejectedValueOnce(new Error('offline'));
      await startupListenerCallback?.();
      expect(mockNotificationsCreate).toHaveBeenCalledTimes(1);
      expect(mockNotificationsCreate.mock.calls[0][0].message).toBe(
        '1 opened, 1 needs attention.\nReport: Compare prices'
      );
    });
    it('keeps B and its alarm when a stale manager deletes A', async () => {
      await Promise.all([
        send({ type: 'create', source: 42, tab: b }),
        send({ type: 'delete', id: 42 }),
      ]);
      expect(stored).toEqual([{ ...b, id: expect.any(Number) }]);
      expect(stored[0].id).not.toBe(42);
      const name = `snoozed-tab-${stored[0].id}`;
      expect(mockAlarmsCreate).toHaveBeenCalledWith(name, { when: b.wakeTime });
      const clock = vi.spyOn(Date, 'now').mockReturnValue(b.wakeTime);
      try {
        await alarmListenerCallback?.({ name, scheduledTime: b.wakeTime });
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 10);
        });
      } finally {
        clock.mockRestore();
      }
      expect(mockTabsCreate).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ url: b.url })
      );
      expect(stored).toEqual([]);
    });
  });

  describe('chrome.alarms.onAlarm Listener', () => {
    const mockAlarm: chrome.alarms.Alarm = {
      name: 'snoozed-tab-123',
      scheduledTime: Date.now(),
    };
    const mockSnoozedTab: SnoozedTab = {
      id: 123,
      url: 'https://example.com',
      title: 'Example Tab',
      wakeTime: Date.now() - 1000,
      favicon: 'icon.png',
      createdAt: Date.now(),
      isRecurring: false,
    };

    it('should create tab with active: false if openInBg is true', async () => {
      const settingsOpenBg: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: true,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settingsOpenBg);
      mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [mockSnoozedTab] });

      expect(alarmListenerCallback).toBeDefined();
      if (!alarmListenerCallback) throw new Error('alarm listener not defined');

      alarmListenerCallback(mockAlarm);
      await new Promise<void>((r) => {
        setTimeout(() => r(), 0);
      });

      // Non-recurring: fetched once on startup
      expect(getSnoozrSettings).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: mockSnoozedTab.url,
        active: false,
      });
      expect(mockNotificationsCreate).toHaveBeenCalled();
      expect(mockStorageLocalSet).toHaveBeenCalledWith({ snoozedTabs: [] });
    });

    it('should create tab with active: true if openInBg is false', async () => {
      const settingsFg: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: false,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settingsFg);
      mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [mockSnoozedTab] });

      expect(alarmListenerCallback).toBeDefined();
      if (!alarmListenerCallback) throw new Error('alarm listener not defined');

      alarmListenerCallback(mockAlarm);
      await new Promise<void>((r) => {
        setTimeout(() => r(), 0);
      });

      // Non-recurring: fetched once
      expect(getSnoozrSettings).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: mockSnoozedTab.url,
        active: true,
      });
    });

    it('should handle recurring tabs correctly with openInBg setting', async () => {
      const recurringTab: SnoozedTab = {
        ...mockSnoozedTab,
        isRecurring: true,
        recurrencePattern: { type: 'daily', time: '09:00' },
        id: 456,
      };
      const alarmForRecurring: chrome.alarms.Alarm = {
        name: 'snoozed-tab-456',
        scheduledTime: Date.now(),
      };
      const settingsOpenBg2: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: true,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settingsOpenBg2);
      mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [recurringTab] });

      expect(alarmListenerCallback).toBeDefined();
      if (!alarmListenerCallback) throw new Error('alarm listener not defined');

      alarmListenerCallback(alarmForRecurring);
      await new Promise<void>((r) => {
        setTimeout(() => r(), 0);
      });

      expect(mockTabsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ active: false })
      );
      expect(mockAlarmsCreate).toHaveBeenCalledWith(
        expect.stringContaining('snoozed-tab-'),
        expect.objectContaining({ when: expect.any(Number) })
      );
      expect(mockStorageLocalSet).toHaveBeenCalled();
    });

    it('includes note in notification message when present', async () => {
      const settings: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: false,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settings);
      const withNote: SnoozedTab = {
        ...mockSnoozedTab,
        note: 'Finish report and email Alice',
      };
      mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [withNote] });

      expect(alarmListenerCallback).toBeDefined();
      if (!alarmListenerCallback) throw new Error('alarm listener not defined');
      alarmListenerCallback(mockAlarm);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(mockNotificationsCreate).toHaveBeenCalled();
      const notifArg = mockNotificationsCreate.mock.calls.at(-1)?.[0] as
        | chrome.notifications.NotificationOptions<true>
        | undefined;
      expect(notifArg).toBeDefined();
      expect(notifArg?.message).toContain(
        'Note: Finish report and email Alice'
      );
    });

    it('does not include Note label when no note is set', async () => {
      const settings: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: false,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settings);
      mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [mockSnoozedTab] });

      expect(alarmListenerCallback).toBeDefined();
      if (!alarmListenerCallback) throw new Error('alarm listener not defined');
      alarmListenerCallback(mockAlarm);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });

      const notifArg = mockNotificationsCreate.mock.calls.at(-1)?.[0] as
        | chrome.notifications.NotificationOptions<true>
        | undefined;
      expect(notifArg).toBeDefined();
      expect(notifArg?.message).not.toMatch(/\bNote:/);
    });
  });

  describe('chrome.runtime.onStartup Listener (tabsToWake)', () => {
    const now = Date.now();
    const tabToWake1: SnoozedTab = {
      id: 789,
      url: 'https://example.com/page1',
      title: 'Page 1',
      wakeTime: now - 2000,
      createdAt: now - 4000,
      isRecurring: false,
    };
    const tabToWake2: SnoozedTab = {
      id: 101,
      url: 'https://example.com/page2',
      title: 'Page 2',
      wakeTime: now - 1000,
      createdAt: now - 3000,
      isRecurring: false,
    };
    const tabNotToWake: SnoozedTab = {
      id: 112,
      url: 'https://example.com/page3',
      title: 'Page 3',
      wakeTime: now + 3600000,
      createdAt: now - 2000,
      isRecurring: false,
    };

    it('should create tabs with active: false if openInBg is true', async () => {
      const settingsOpenBg3: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: true,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settingsOpenBg3);
      mockStorageLocalGet.mockResolvedValue({
        snoozedTabs: [tabToWake1, tabToWake2, tabNotToWake],
      });

      expect(startupListenerCallback).toBeDefined();
      if (!startupListenerCallback)
        throw new Error('startup listener not defined');

      await startupListenerCallback();

      // Settings are fetched once and reused for non-recurring tabs
      expect(getSnoozrSettings).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledTimes(2);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: tabToWake1.url,
        active: false,
      });
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: tabToWake2.url,
        active: false,
      });
      const firstSetArg = mockStorageLocalSet.mock.lastCall![0];
      expect(firstSetArg.snoozedTabs).toEqual([tabNotToWake]);
    });

    it('keeps the active tab on startup even with a foreground preference', async () => {
      const settingsFg2: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: false,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settingsFg2);
      mockStorageLocalGet.mockResolvedValue({ snoozedTabs: [tabToWake1] });

      expect(startupListenerCallback).toBeDefined();
      if (!startupListenerCallback)
        throw new Error('startup listener not defined');

      await startupListenerCallback();

      // Non-recurring: fetched once on startup only
      expect(getSnoozrSettings).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: tabToWake1.url,
        active: false,
      });
    });

    it('should correctly reschedule recurring tabs on startup, respecting openInBg', async () => {
      const recurringTabToWake: SnoozedTab = {
        ...tabToWake1,
        id: 1314,
        isRecurring: true,
        recurrencePattern: {
          type: 'weekly',
          daysOfWeek: [new Date(tabToWake1.wakeTime).getDay()],
          time: '09:00',
        },
      };
      const settingsOpenBg4: SnoozrSettings = {
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: true,
      };
      vi.mocked(getSnoozrSettings).mockResolvedValue(settingsOpenBg4);
      mockStorageLocalGet.mockResolvedValue({
        snoozedTabs: [recurringTabToWake, tabNotToWake],
      });

      expect(startupListenerCallback).toBeDefined();
      if (!startupListenerCallback)
        throw new Error('startup listener not defined');

      await startupListenerCallback();

      // Check eligibility and reschedule against the same settings snapshot.
      expect(getSnoozrSettings).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ url: recurringTabToWake.url, active: false })
      );
      expect(mockAlarmsCreate).toHaveBeenCalledWith(
        expect.stringMatching(/^snoozed-tab-\d+$/),
        expect.objectContaining({ when: expect.any(Number) })
      );
      const snoozedTabsCall = mockStorageLocalSet.mock.lastCall![0].snoozedTabs;
      expect(snoozedTabsCall).toEqual(
        expect.arrayContaining([
          tabNotToWake,
          expect.objectContaining({
            url: recurringTabToWake.url,
            isRecurring: true,
            wakeTime: expect.any(Number),
          }),
        ])
      );
      expect(snoozedTabsCall.length).toBe(2);
    });
  });

  describe('regression: startup + alarm duplicate open (current behavior)', () => {
    it('opens the same overdue tab only once when startup and alarm overlap (expected behavior)', async () => {
      const now = Date.now();
      const overdue: SnoozedTab = {
        id: 9999,
        url: 'https://dup.example.com',
        title: 'Dup',
        wakeTime: now - 10_000,
        createdAt: now - 20_000,
        isRecurring: false,
      };

      // Use stateful storage mocks to reflect updates performed by background code
      const store: { snoozedTabs: SnoozedTab[] } = { snoozedTabs: [overdue] };
      mockStorageLocalGet.mockImplementation(async () => ({ ...store }));
      mockStorageLocalSet.mockImplementation(
        async (val: { snoozedTabs?: SnoozedTab[] }) => {
          if (val && Array.isArray(val.snoozedTabs)) {
            store.snoozedTabs = val.snoozedTabs;
          }
        }
      );

      // Startup must override the foreground preference
      vi.mocked(getSnoozrSettings).mockResolvedValue({
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: false,
      });

      expect(startupListenerCallback).toBeDefined();
      if (!startupListenerCallback)
        throw new Error('startup listener not defined');
      expect(alarmListenerCallback).toBeDefined();
      if (!alarmListenerCallback) throw new Error('alarm listener not defined');

      // Simulate race: during the first tabs.create (startup), fire the alarm for the same tab
      const alarm: chrome.alarms.Alarm = {
        name: `snoozed-tab-${overdue.id}`,
        scheduledTime: now,
      } as chrome.alarms.Alarm;
      mockTabsCreate.mockImplementationOnce(async () => {
        await alarmListenerCallback!(alarm);
        return undefined as unknown as chrome.tabs.Tab;
      });

      await startupListenerCallback();

      // Allow the queued alarm task to process
      await new Promise<void>((r) => {
        setTimeout(() => r(), 0);
      });

      // Desired behavior: only one open
      expect(mockTabsCreate).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenNthCalledWith(1, {
        url: overdue.url,
        active: false,
      });
    });
  });

  describe('startup deduplication for duplicate storage entries', () => {
    it('opens a duplicate-overdue entry only once', async () => {
      const now = Date.now();
      const overdue: SnoozedTab = {
        id: 2024,
        url: 'https://dedup.example.com',
        title: 'Dedup',
        wakeTime: now - 1000,
        createdAt: now - 2000,
        isRecurring: false,
      };

      mockStorageLocalGet.mockResolvedValue({
        snoozedTabs: [overdue, { ...overdue }],
      });
      vi.mocked(getSnoozrSettings).mockResolvedValue({
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: true,
      });

      expect(startupListenerCallback).toBeDefined();
      if (!startupListenerCallback)
        throw new Error('startup listener not defined');

      await startupListenerCallback();

      expect(mockTabsCreate).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: overdue.url,
        active: false,
      });
      // clear called for the id
      expect(mockAlarmsClear).toHaveBeenCalledWith(`snoozed-tab-${overdue.id}`);
    });
  });

  describe('race window: alarm fires before startup storage.set completes', () => {
    it('still opens only once when alarm fires before storage rewrite', async () => {
      const now = Date.now();
      const overdue: SnoozedTab = {
        id: 8080,
        url: 'https://race.example.com',
        title: 'Race',
        wakeTime: now - 10_000,
        createdAt: now - 20_000,
        isRecurring: false,
      };

      // Stateful store with overdue
      const store: { snoozedTabs: SnoozedTab[] } = { snoozedTabs: [overdue] };
      mockStorageLocalGet.mockImplementation(async () => ({ ...store }));

      // When startup attempts to write the new snoozedTabs, trigger the alarm BEFORE we mutate store
      mockStorageLocalSet.mockImplementation(
        async (val: { snoozedTabs?: SnoozedTab[] }) => {
          // Fire the alarm listener first, simulating alarm occurring while startup is still working
          const alarm: chrome.alarms.Alarm = {
            name: `snoozed-tab-${overdue.id}`,
            scheduledTime: now,
          } as chrome.alarms.Alarm;
          if (alarmListenerCallback) {
            await alarmListenerCallback(alarm);
          }
          // Now apply the storage mutation that removes the overdue entry
          if (val && Array.isArray(val.snoozedTabs)) {
            store.snoozedTabs = val.snoozedTabs;
          }
        }
      );

      vi.mocked(getSnoozrSettings).mockResolvedValue({
        startOfDay: '09:00',
        endOfDay: '18:00',
        startOfWeek: 1,
        startOfWeekend: 6,
        openInBg: false,
      });

      expect(startupListenerCallback).toBeDefined();
      if (!startupListenerCallback)
        throw new Error('startup listener not defined');

      await startupListenerCallback();

      // Allow any queued tasks to flush
      await new Promise<void>((r) => {
        setTimeout(() => r(), 0);
      });

      // Only one open despite alarm firing during startup window
      expect(mockTabsCreate).toHaveBeenCalledTimes(1);
      expect(mockTabsCreate).toHaveBeenCalledWith({
        url: overdue.url,
        active: false,
      });
    });
  });
});
