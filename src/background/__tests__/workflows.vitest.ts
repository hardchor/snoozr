import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  NEXT_STARTUP,
  ReopenedTab,
  RepeatChoice,
  SnoozedTab,
  UndoReceipt,
} from '../../types';

const hour = 3600000;
const now = new Date(2026, 4, 4, 10).getTime();
const tab = {
  url: 'https://guide.test/',
  title: 'Edited',
  note: 'Check opening times',
  createdAt: now,
  wakeTime: now + hour,
};
const command = { type: 'create' as const, source: 7, tab, delayMs: hour };

function storage<T extends object>(data: T) {
  return {
    get: vi.fn(async () => structuredClone(data)),
    set: vi.fn(async (changes: Partial<T>) => {
      Object.assign(data, structuredClone(changes));
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      [keys].flat().forEach((key) => Reflect.deleteProperty(data, key));
    }),
  };
}

function browser() {
  const local: {
    snoozedTabs: SnoozedTab[];
    undo?: UndoReceipt;
    lastSnooze?: RepeatChoice | null;
    historyEnabled?: boolean;
    reopenedTabs?: ReopenedTab[];
  } = { snoozedTabs: [] };
  const session: Record<string, unknown> = {};
  const alarms = new Map<string, number>();
  const pages = new Map(
    [7, 8].map((id) => [
      id,
      { id, url: tab.url, windowId: 3, highlighted: true },
    ])
  );
  const api = {
    storage: {
      local: storage(local),
      session: storage(session),
      sync: { get: (_key: string, cb: (v: object) => void) => cb({}) },
    },
    alarms: {
      create: vi.fn(async (name: string, { when }: { when: number }) => {
        alarms.set(name, when);
      }),
      clear: vi.fn(async (name: string) => alarms.delete(name)),
    },
    tabs: {
      get: vi.fn(async (id: number) => {
        const page = pages.get(id);
        if (!page) throw Error('Missing tab');
        return page;
      }),
      remove: vi.fn(async (id: number) => {
        pages.delete(id);
      }),
      create: vi.fn(async ({ url }: { url: string }) => {
        const page = { id: 21, url, windowId: 3, highlighted: true };
        pages.set(page.id, page);
        return page;
      }),
    },
    notifications: { create: vi.fn(async () => 'ok') },
  };
  vi.stubGlobal('chrome', api);
  return { api, local, session, alarms, pages };
}

let apply: typeof import('../commands').default;
let ctx: ReturnType<typeof browser>;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  ctx = browser();
  apply = (await import('../commands')).default;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('retries only the close after a committed save, even across a worker restart', async () => {
  const { api, local, alarms, pages } = ctx;
  api.tabs.remove.mockRejectedValueOnce(Error('busy'));
  await apply(command);
  expect(api.notifications.create).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringMatching(/saved.*open/i) })
  );
  const [saved] = local.snoozedTabs;
  expect(pages.has(7)).toBe(true);
  vi.resetModules();
  vi.advanceTimersByTime(1000);
  await (
    await import('../commands')
  ).default({ ...command, tab: { ...tab, wakeTime: Date.now() + hour } });
  expect(local.snoozedTabs).toEqual([saved]);
  expect(alarms).toEqual(new Map([[`snoozed-tab-${saved.id}`, tab.wakeTime]]));
  expect(pages.has(7)).toBe(false);
  await apply({ ...command, source: 8 });
  expect(local.snoozedTabs).toHaveLength(2);
});

it('stores timing only on successful saves including the recurrence pattern', async () => {
  const { api, local, alarms, pages } = ctx;
  await apply(command);
  expect(local.lastSnooze).toEqual({ delayMs: hour });
  const fixed = { type: 'create' as const, source: 8, tab };
  api.storage.local.set.mockRejectedValueOnce(Error('quota'));
  await expect(apply(fixed)).rejects.toThrow();
  expect(local.lastSnooze).toEqual({ delayMs: hour });
  expect(pages.has(8)).toBe(true);
  expect(alarms.size).toBe(1);
  await apply(fixed);
  expect(local.lastSnooze).toEqual({ wakeTime: tab.wakeTime });
  pages.set(9, { id: 9, url: tab.url, windowId: 3, highlighted: true });
  await apply({
    ...fixed,
    source: 9,
    tab: {
      ...tab,
      isRecurring: true,
      recurrencePattern: { type: 'daily', time: '11:00' },
    },
  });
  expect(local.lastSnooze).toEqual({
    recurrencePattern: { type: 'daily', time: '11:00' },
  });
});

const batch = {
  type: 'batch' as const,
  entries: [
    { source: 7, tab },
    { source: 8, tab: { ...tab, title: 'Other', note: undefined } },
  ],
};
it('schedules a whole selection before closing, rolls back a failed alarm, then retries once', async () => {
  const { api, local, alarms, pages } = ctx;
  api.alarms.create
    .mockImplementationOnce(async (name, { when }) => {
      alarms.set(name, when);
    })
    .mockRejectedValueOnce(Error('quota'));
  await expect(apply(batch)).rejects.toThrow();
  expect(pages.size).toBe(2);
  expect(local.snoozedTabs).toEqual([]);
  expect(alarms.size).toBe(0);
  api.tabs.remove.mockRejectedValueOnce(Error('in use'));
  await apply(batch);
  expect(local.snoozedTabs.map((t) => t.title)).toEqual(['Edited', 'Other']);
  expect(alarms.size).toBe(2);
  expect(pages.size).toBe(1);
  expect(api.notifications.create).toHaveBeenCalledTimes(1);
  const [source] = pages.keys();
  await apply({ ...command, source });
  expect(pages.size).toBe(0);
  expect(alarms.size).toBe(2);
});
it('leaves a stale selection untouched', async () => {
  const { local, alarms, pages } = ctx;
  pages.get(8)!.highlighted = false;
  await expect(apply(batch)).rejects.toThrow(/selection/i);
  expect(local.snoozedTabs).toEqual([]);
  expect(pages.size).toBe(2);
  expect(alarms.size).toBe(0);
});

it.each([false, true])(
  'postpones only the returned occurrence for one hour (recurring: %s)',
  async (recurring) => {
    const { local, alarms, pages, session, api } = ctx;
    const { wake } = await import('../wake');
    const due: SnoozedTab = {
      ...tab,
      id: 456,
      wakeTime: now,
      ...(recurring
        ? {
            isRecurring: true,
            recurrencePattern: { type: 'daily', time: '10:00' },
          }
        : {}),
    };
    local.snoozedTabs = [due];
    await wake(local.snoozedTabs, due);
    expect(local.reopenedTabs).toBeUndefined();
    expect(session['returned:21']).toMatchObject({
      title: tab.title,
      url: tab.url,
      note: tab.note,
      openedAt: now,
    });
    const series = structuredClone(local.snoozedTabs);
    expect(series.length).toBe(recurring ? 1 : 0);
    const postpone = { type: 'postpone' as const, id: 456, source: 21 };
    api.alarms.create.mockRejectedValueOnce(Error('No alarms'));
    await expect(apply(postpone)).rejects.toThrow();
    expect(local.snoozedTabs).toEqual(series);
    expect(pages.has(21)).toBe(true);
    await apply(postpone);
    expect(pages.has(21)).toBe(false);
    await expect(apply(postpone)).rejects.toThrow();
    const copy = local.snoozedTabs[series.length];
    expect(copy).toEqual({ ...tab, id: expect.any(Number) });
    expect(alarms.get(`snoozed-tab-${copy.id}`)).toBe(now + hour);
    vi.advanceTimersByTime(hour);
    await wake(local.snoozedTabs, copy);
    expect(api.tabs.create).toHaveBeenCalledTimes(2);
    expect(local.snoozedTabs).toEqual(series);
    expect(alarms.size).toBe(series.length);
    if (recurring)
      expect(alarms.get(`snoozed-tab-${series[0].id}`)).toEqual(
        series[0].wakeTime
      );
  }
);

it('keeps only the latest 50 successful returns in this profile, never failed wakes or active tabs', async () => {
  const { local, api, alarms } = ctx;
  await apply({ type: 'setHistory', enabled: true });
  const old = Array.from({ length: 50 }, (_, i) => ({
    id: i,
    url: tab.url,
    openedAt: now - i - 1,
  }));
  local.reopenedTabs = old;
  local.snoozedTabs = [
    { ...tab, id: 456 },
    { ...tab, id: 457 },
  ];
  api.tabs.create.mockRejectedValueOnce(Error('failed to open'));
  await expect(apply({ type: 'wake', id: 457 })).rejects.toThrow();
  expect(local.reopenedTabs).toEqual(old);
  await apply({ type: 'wake', id: 456 });
  expect(local.reopenedTabs).toEqual([
    { id: 456, title: tab.title, url: tab.url, note: tab.note, openedAt: now },
    ...old.slice(0, 49),
  ]);
  const active = structuredClone(local.snoozedTabs);
  await apply({ type: 'clearHistory' });
  vi.resetModules();
  expect(local.reopenedTabs).toEqual([]);
  expect(local.historyEnabled).toBe(true);
  expect(local.snoozedTabs).toEqual(active);
  expect(alarms.size).toBe(0);
  await (await import('../commands')).default({ type: 'wake', id: 457 });
  expect(local.reopenedTabs).toHaveLength(1);
  await apply({ type: 'setHistory', enabled: false });
  expect(local.reopenedTabs).toEqual([]);
  expect(local.historyEnabled).toBe(false);
});

it('moves a history entry to a one-time reminder only after saving, without moving the next repeat', async () => {
  const { local, alarms, api } = ctx;
  await apply({ type: 'setHistory', enabled: true });
  local.snoozedTabs = [
    {
      ...tab,
      id: 456,
      isRecurring: true,
      recurrencePattern: { type: 'daily', time: '10:00' },
    },
  ];
  await apply({ type: 'wake', id: 456 });
  const [next] = local.snoozedTabs;
  const again = {
    type: 'resnooze' as const,
    id: 456,
    wakeTime: now + 2 * hour,
  };
  api.storage.local.set.mockRejectedValueOnce(Error('quota'));
  await expect(apply(again)).rejects.toThrow();
  expect(local.reopenedTabs).toHaveLength(1);
  expect(ctx.session['returned:21']).toEqual(local.reopenedTabs?.[0]);
  expect(local.snoozedTabs).toEqual([next]);
  expect(alarms.size).toBe(1);
  await apply(again);
  expect(local.reopenedTabs).toEqual([]);
  expect(local.snoozedTabs).toEqual([
    next,
    { ...tab, id: expect.any(Number), wakeTime: again.wakeTime },
  ]);
  expect(alarms.get(`snoozed-tab-${next.id}`)).toBe(next.wakeTime);
  await expect(apply(again)).rejects.toThrow();
  expect(alarms.size).toBe(2);
  expect(api.tabs.remove).not.toHaveBeenCalled();
});

it.each(['postpone', 'resnooze'] as const)(
  'consumes both ways to move a return after %s succeeds',
  async (first) => {
    const { local, alarms } = ctx;
    await apply({ type: 'setHistory', enabled: true });
    local.snoozedTabs = [{ ...tab, id: 456 }];
    await apply({ type: 'wake', id: 456 });
    const actions = {
      postpone: { type: 'postpone' as const, id: 456, source: 21 },
      resnooze: {
        type: 'resnooze' as const,
        id: 456,
        wakeTime: now + 2 * hour,
      },
    };
    await apply(actions[first]);
    await expect(
      apply(actions[first === 'postpone' ? 'resnooze' : 'postpone'])
    ).rejects.toThrow();
    expect(local.snoozedTabs).toHaveLength(1);
    expect(alarms.size).toBe(1);
  }
);

it('does not close a page that navigated during a save', async () => {
  const { api, local, pages, alarms } = ctx;
  api.storage.local.set.mockImplementationOnce(async (changes) => {
    Object.assign(local, changes);
    pages.get(7)!.url = 'https://other.test/';
  });
  await apply(command);
  expect(api.tabs.remove).not.toHaveBeenCalled();
  expect(pages.get(7)?.url).toBe('https://other.test/');
  expect(alarms.size).toBe(1);
  expect(local.snoozedTabs).toMatchObject([tab]);
});

it('matches a newly returned backup to its own history entry even when the imported ID was reused', async () => {
  const { local, session } = ctx;
  await apply({ type: 'setHistory', enabled: true });
  const old = { id: 456, url: 'https://older.test/', openedAt: now - 1 };
  local.reopenedTabs = [old];
  local.snoozedTabs = [{ ...tab, id: 456 }];
  await apply({ type: 'wake', id: 456 });
  const latest = local.reopenedTabs[0];
  expect(latest.id).not.toBe(old.id);
  expect(session['returned:21']).toEqual(latest);
  await apply({ type: 'postpone', id: latest.id, source: 21 });
  expect(local.reopenedTabs).toEqual([old]);
});

it('explains a failed schedule and leaves all tabs ready for retry', async () => {
  const { api, pages, local, alarms } = ctx;
  api.alarms.create.mockRejectedValueOnce(Error('MAX_ALARMS'));
  await expect(apply(batch)).rejects.toThrow(/could not snooze.*still open/i);
  expect(local.snoozedTabs).toEqual([]);
  expect(alarms.size).toBe(0);
  expect(pages.size).toBe(2);
});

it('schedules a fresh reminder if the original close and the later wake both failed', async () => {
  const { local, api, alarms, pages } = ctx;
  api.tabs.remove.mockRejectedValueOnce(Error('busy'));
  await apply(command);
  const [first] = local.snoozedTabs;
  vi.advanceTimersByTime(hour);
  api.tabs.create.mockRejectedValueOnce(Error('could not open'));
  await expect(apply({ type: 'wake', id: first.id })).rejects.toThrow();
  expect(pages.has(7)).toBe(true);
  await apply({
    ...command,
    tab: { ...tab, createdAt: now + hour, wakeTime: now + 2 * hour },
  });
  expect([...alarms.values()]).toEqual([now + 2 * hour]);
  expect(local.snoozedTabs).toContainEqual({ ...first, wakeStatus: 'failed' });
  expect(pages.has(7)).toBe(false);
});

it('prevents a second Not now if History cannot clear the original tab action', async () => {
  const { local, api, alarms } = ctx;
  await apply({ type: 'setHistory', enabled: true });
  local.snoozedTabs = [{ ...tab, id: 456 }];
  await apply({ type: 'wake', id: 456 });
  api.storage.session.remove.mockRejectedValueOnce(
    Error('session write failed')
  );
  const again = {
    type: 'resnooze' as const,
    id: 456,
    wakeTime: now + 2 * hour,
  };
  await expect(apply(again)).rejects.toThrow();
  expect(local.reopenedTabs).toHaveLength(1);
  expect(alarms.size).toBe(0);
  await apply(again);
  await expect(
    apply({ type: 'postpone', id: 456, source: 21 })
  ).rejects.toThrow();
  expect(alarms.size).toBe(1);
});

it.each(['deadline', 'note', 'series'])(
  'keeps the tab open when a retry changes the %s',
  async (change) => {
    const { local, api, alarms, pages } = ctx;
    api.tabs.remove.mockRejectedValueOnce(Error('busy'));
    await apply(command);
    const saved = structuredClone(local.snoozedTabs);
    const edited: Omit<SnoozedTab, 'id'> = { ...tab };
    if (change === 'deadline') edited.wakeTime = now + 2 * hour;
    if (change === 'note') edited.note = 'Check the train platform';
    if (change === 'series') {
      edited.isRecurring = true;
      edited.recurrencePattern = { type: 'daily', time: '11:00' };
    }
    await expect(
      apply({ type: 'create', source: 7, tab: edited })
    ).rejects.toThrow(/already snoozed/i);
    expect(pages.has(7)).toBe(true);
    expect(local.snoozedTabs).toEqual(saved);
    expect([...alarms.values()]).toEqual([now + hour]);
  }
);

it('leaves the whole selection open when a saved tab conflicts with the new time', async () => {
  const { local, api, alarms, pages } = ctx;
  api.tabs.remove.mockRejectedValueOnce(Error('busy'));
  await apply(command);
  const saved = structuredClone(local.snoozedTabs);
  const entries = batch.entries
    .map(({ source, tab: entry }) => ({
      source,
      tab: { ...entry, wakeTime: now + 2 * hour },
    }))
    .reverse();
  await expect(apply({ ...batch, entries, delayMs: 2 * hour })).rejects.toThrow(
    /already snoozed/i
  );
  expect([...pages.keys()]).toEqual([7, 8]);
  expect(local.snoozedTabs).toEqual(saved);
  expect([...alarms.values()]).toEqual([now + hour]);
});

it('does not close a retry with a different hourly rule but the same next time', async () => {
  const { local, api, alarms, pages } = ctx;
  const pattern = {
    type: 'hourly' as const,
    intervalHours: 4,
    activeHours: { start: '11:00', end: '17:00' },
  };
  const entry = { ...tab, isRecurring: true, recurrencePattern: pattern };
  const create = { type: 'create' as const, source: 7, tab: entry };
  api.tabs.remove.mockRejectedValueOnce(Error('busy'));
  await apply(create);
  const original = structuredClone(local.snoozedTabs);
  await Promise.all(
    [
      { intervalHours: 2 },
      { weekdaysOnly: true },
      { activeHours: { start: '11:00', end: '19:00' } },
    ].map(async (fields) => {
      await expect(
        apply({
          ...create,
          tab: { ...entry, recurrencePattern: { ...pattern, ...fields } },
        })
      ).rejects.toThrow(/already snoozed/);
    })
  );
  expect(pages.has(7)).toBe(true);
  await apply(create);
  expect(pages.has(7)).toBe(false);
  expect(local.snoozedTabs).toEqual(original);
  expect([...alarms.values()]).toEqual([tab.wakeTime]);
});

it('rejects invalid hourly creates and edits before changing tabs or alarms', async () => {
  const { local, pages, alarms } = ctx;
  const recurrencePattern = { type: 'hourly' as const, intervalHours: 0 };
  const entry = { ...tab, isRecurring: true, recurrencePattern };
  await expect(
    apply({ type: 'create', source: 7, tab: entry })
  ).rejects.toThrow(/hour/i);
  expect(pages.has(7)).toBe(true);
  expect(alarms.size).toBe(0);
  const original = {
    ...entry,
    id: 12,
    recurrencePattern: { ...recurrencePattern, intervalHours: 1 },
  };
  await apply({ type: 'merge', tabs: [original] });
  await expect(
    apply({ type: 'edit', id: 12, wakeTime: now + 2 * hour, recurrencePattern })
  ).rejects.toThrow(/hour/i);
  expect(local.snoozedTabs).toEqual([original]);
  expect([...alarms.values()]).toEqual([tab.wakeTime]);
});

function mixedWindow() {
  const { api, pages } = ctx;
  const group = { id: 41, title: 'Prague', color: 'purple', collapsed: false };
  const live = [...pages.values()].map((page, index) =>
    Object.assign(page, {
      index,
      groupId: index ? 41 : -1,
      pinned: !index,
      highlighted: !index,
    })
  );
  const query = vi.fn(async () => live);
  Object.assign(api.tabs, { query });
  Object.assign(api, { tabGroups: { get: vi.fn(async () => group) } });
  return {
    live,
    query,
    group,
    windowBatch: { ...batch, collection: { windowId: 3 } },
  };
}

it('does not close unconfirmed pages if a window changes before or during save', async () => {
  const { live, query, windowBatch } = mixedWindow();
  const changed = [...live, { ...live[1], id: 9 }];
  query.mockResolvedValueOnce(changed);
  await expect(apply(windowBatch)).rejects.toThrow(/changed/);
  expect(ctx.alarms.size).toBe(0);
  query.mockResolvedValueOnce(live).mockResolvedValueOnce(changed);
  await apply(windowBatch);
  expect(ctx.api.tabs.remove).not.toHaveBeenCalled();
  expect(ctx.local.snoozedTabs).toHaveLength(2);
  expect(ctx.api.notifications.create).toHaveBeenCalledOnce();
  await apply(windowBatch);
  expect(ctx.local.snoozedTabs).toHaveLength(2);
  expect(ctx.pages.size).toBe(0);
});
it('keeps the window open on storage failure, then saves pins, order and group before closing', async () => {
  const { windowBatch, group } = mixedWindow();
  ctx.api.storage.local.set.mockRejectedValueOnce(Error('full'));
  await expect(apply(windowBatch)).rejects.toThrow(/still open/);
  expect(ctx.pages.size).toBe(2);
  expect(ctx.alarms.size).toBe(0);
  await apply(windowBatch);
  const [first, second] = ctx.local.snoozedTabs;
  expect(first.layout).toMatchObject({ index: 0, pinned: true, window: true });
  expect(second.layout).toEqual({
    batch: first.layout?.batch,
    window: true,
    index: 1,
    pinned: false,
    group,
  });
  expect(ctx.pages.size).toBe(0);
  await apply({ type: 'merge', tabs: [first, second] });
  expect(ctx.local.snoozedTabs[2].layout?.batch).not.toBe(first.layout?.batch);
  expect(ctx.local.snoozedTabs[2].layout?.batch).toBe(
    ctx.local.snoozedTabs[3].layout?.batch
  );
});
it('snoozes a group without touching its pinned neighbor', async () => {
  const { live, query, group } = mixedWindow();
  const request = {
    ...batch,
    entries: batch.entries.slice(1),
    collection: { windowId: 3, groupId: 41 },
  };
  query.mockResolvedValueOnce([{ ...live[1], groupId: 44 }]);
  await expect(apply(request)).rejects.toThrow(/changed/);
  await apply(request);
  expect(ctx.local.snoozedTabs[0].layout).toMatchObject({
    window: false,
    group,
  });
  expect([...ctx.pages.keys()]).toEqual([7]);
});

it('undoes a series once without advancing it or writing history', async () => {
  const { local, alarms, api } = ctx;
  local.historyEnabled = true;
  await apply({
    type: 'create',
    source: 7,
    tab: {
      ...tab,
      isRecurring: true,
      recurrencePattern: { type: 'daily', time: '11:00' },
    },
  });
  const undo = { type: 'undo' as const, token: local.undo!.token };
  await apply(undo);
  await expect(apply(undo)).rejects.toThrow();
  expect(api.tabs.create).toHaveBeenCalledTimes(1);
  expect(local.snoozedTabs).toEqual([]);
  expect(alarms.size).toBe(0);
  expect(local.reopenedTabs).toBeUndefined();
});
it('undo skips an unclosed original and creates no startup alarms', async () => {
  const { local, alarms, api } = ctx;
  api.tabs.remove.mockRejectedValueOnce(Error('busy'));
  await apply({
    type: 'create',
    source: 7,
    tab: { ...tab, wakeTime: NEXT_STARTUP },
  });
  expect(alarms.size).toBe(0);
  await apply({ type: 'undo', token: local.undo!.token });
  expect(api.tabs.create).not.toHaveBeenCalled();
  expect(local.snoozedTabs).toEqual([]);
});
it('rejects stale and expired undo actions', async () => {
  const { local } = ctx;
  await apply(command);
  const { token } = local.undo!;
  await apply({ ...command, source: 8 });
  await expect(apply({ type: 'undo', token })).rejects.toThrow();
  vi.advanceTimersByTime(61000);
  await expect(
    apply({ type: 'undo', token: local.undo!.token })
  ).rejects.toThrow();
  expect(local.snoozedTabs).toHaveLength(2);
});

it.each(['alarm', 'storage'])(
  'keeps the original series on manual wake %s failure and retries once',
  async (failure) => {
    const { local, api, alarms } = ctx;
    const original = {
      ...tab,
      id: 42,
      isRecurring: true,
      recurrencePattern: { type: 'hourly' as const, intervalHours: 1 },
    };
    await apply({ type: 'merge', tabs: [original] });
    const action = { type: 'wake' as const, id: 42 };
    if (failure === 'alarm')
      api.alarms.create.mockRejectedValueOnce(Error('quota'));
    else api.storage.local.set.mockRejectedValueOnce(Error('write failed'));
    await expect(apply(action)).rejects.toThrow(/schedule the next/i);
    expect(local.snoozedTabs).toEqual([original]);
    expect(alarms).toEqual(new Map([['snoozed-tab-42', tab.wakeTime]]));
    expect(api.tabs.create).not.toHaveBeenCalled();
    await apply(action);
    expect(api.tabs.create).toHaveBeenCalledTimes(1);
    const [next] = local.snoozedTabs;
    expect(local.snoozedTabs).toEqual([
      { ...original, id: next.id, wakeTime: now + 2 * hour },
    ]);
    expect(alarms).toEqual(
      new Map([[`snoozed-tab-${next.id}`, next.wakeTime]])
    );
  }
);

it('restores exact legacy blank pages without enabling new blank snoozes', async () => {
  const { parseBackup, isSnoozableUrl } = await import('../../utils/snoozes');
  const blank = { ...tab, id: 42, url: 'about:blank' };
  expect(isSnoozableUrl(blank.url)).toBe(false);
  expect(parseBackup([blank])).toEqual({ tabs: [blank], skipped: 0 });
  const backup = parseBackup({
    snoozedTabs: [
      blank,
      { ...tab, id: 43 },
      { ...blank, url: 'about:blank#x' },
      { ...blank, url: 'about:settings' },
      { ...blank, note: 42 },
    ],
  });
  expect(backup).toEqual({ tabs: [blank, { ...tab, id: 43 }], skipped: 3 });
  await apply({ type: 'replace', tabs: backup.tabs });
  expect(ctx.local.snoozedTabs).toEqual(backup.tabs);
  expect(ctx.alarms.get('snoozed-tab-42')).toBe(tab.wakeTime);
  await apply({ type: 'wake', id: 42 });
  expect(ctx.api.tabs.create).toHaveBeenCalledWith({ url: 'about:blank' });
});

it('clears the previous alarm on a startup edit and round trips through backup', async () => {
  const { local, alarms } = ctx;
  await apply(command);
  const { id } = local.snoozedTabs[0];
  await apply({ type: 'edit', id, wakeTime: NEXT_STARTUP });
  expect(alarms.size).toBe(0);
  const { parseBackup } = await import('../../utils/snoozes');
  const backup = parseBackup(structuredClone(local));
  await apply({ type: 'replace', tabs: backup.tabs });
  expect(alarms.size).toBe(0);
  expect(local.snoozedTabs).toMatchObject([{ wakeTime: NEXT_STARTUP }]);
  await apply({
    type: 'edit',
    id: local.snoozedTabs[0].id,
    wakeTime: now + hour,
  });
  expect([...alarms.values()]).toEqual([now + hour]);
});
