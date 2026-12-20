// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SnoozedTab } from '../../types';
import { DEFAULT_SNOOZE_PRESETS } from '../../utils/presets';
import Popup from '../Popup';

let stored: SnoozedTab[];
let lastSnooze: unknown;
let session: Record<string, unknown>;
const alarm = vi.fn();
const sendMessage = vi.fn();
const page = {
  id: 7,
  url: 'https://example.org/',
  title: 'Original',
  windowId: 31,
  highlighted: true,
};
const second = {
  ...page,
  id: 8,
  title: 'Other',
  url: 'https://other.example/',
};
let selected: (typeof page)[];
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
async function click(label: string) {
  const target = Array.from(
    host.querySelectorAll<HTMLElement>('button,a')
  ).find(
    (el) =>
      el.getAttribute('aria-label')?.startsWith(label) ||
      el.textContent?.trim().startsWith(label)
  );
  if (!target) throw new Error(`Missing button: ${label}`);
  await act(async () => target.click());
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('close', vi.fn());
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  stored = [];
  lastSnooze = undefined;
  session = {};
  selected = [page];
  let applyCommand: typeof import('../../background/commands').default;
  vi.stubGlobal('chrome', {
    alarms: { create: alarm.mockReset() },
    runtime: {
      sendMessage: sendMessage
        .mockReset()
        .mockImplementation(async (message) => {
          await applyCommand(message.snooze);
          return { ok: true };
        }),
    },
    tabs: {
      remove: vi.fn(),
      get: vi.fn(async (id: number) =>
        id === page.id ? page : { ...second, id }
      ),
      query: async (query: chrome.tabs.QueryInfo) =>
        query.highlighted && query.windowId === page.windowId
          ? selected
          : [page],
    },
    storage: {
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      session: {
        get: async () => ({ ...session }),
        set: async (data: object) => {
          Object.assign(session, data);
        },
        remove: async (key: string) => {
          delete session[key];
        },
      },
      local: {
        get: async () => ({ snoozedTabs: stored, lastSnooze }),
        set: async (data: {
          snoozedTabs: SnoozedTab[];
          lastSnooze?: unknown;
        }) => {
          stored = data.snoozedTabs;
          if ('lastSnooze' in data) lastSnooze = data.lastSnooze;
        },
      },
      sync: {
        get: (_: unknown, cb: (v: object) => void) =>
          cb({
            settings: { clock: '24' },
            snoozePresets: [
              ...DEFAULT_SNOOZE_PRESETS,
              {
                id: 'quick',
                kind: 'relative',
                titleTemplate: 'Quick break',
                relative: { hours: 0.01 },
              },
              {
                id: 'fractional',
                kind: 'relative',
                titleTemplate: 'Tea break',
                relative: { hours: 0.12 },
              },
            ],
          }),
      },
    },
  });
  ({ default: applyCommand } = await import('../../background/commands'));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 12, 8));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<Popup />);
  });
});

async function reopenPopup() {
  await act(async () => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(<Popup />));
}

afterEach(async () => {
  if (host.querySelector('[aria-label="Back to snooze times"]'))
    await click('Back to snooze times');
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('sends the displayed Saturday 09:00 preset to the worker', async () => {
  const button = Array.from(host.querySelectorAll('button')).find((el) =>
    el.textContent?.includes('This weekend')
  );
  const wake = new Date(2026, 11, 12, 9);
  expect(button?.textContent).toContain('09:00');
  expect(button?.title).toContain('Dec 12 09:00');
  vi.setSystemTime(new Date(2026, 11, 12, 8, 59, 59));
  await act(async () => button?.click());
  expect(stored[0].wakeTime).toBe(wake.getTime());
  expect(alarm).toHaveBeenCalledWith(`snoozed-tab-${stored[0].id}`, {
    when: wake.getTime(),
  });
});

async function editDraft() {
  await click('Edit title and note');
  const dialog = host.querySelector('dialog')!;
  await act(async () => {
    const fill = (el: Element, value: string) => {
      Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(el),
        'value'
      )?.set?.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    fill(dialog.querySelector('input')!, 'Read again');
    fill(dialog.querySelector('textarea')!, 'Compare prices');
  });
  await click('Done');
}

it('keeps the edited draft on the custom route', async () => {
  await editDraft();
  await click('Pick a date');
  await click('Snooze until Sun, Dec 13 at 09:00');
  expect(stored[0]).toMatchObject({
    url: page.url,
    title: 'Read again',
    note: 'Compare prices',
  });
});

it('retains the source and draft across Back and a recurring save', async () => {
  await editDraft();
  vi.stubGlobal('chrome', {
    ...chrome,
    tabs: {
      ...chrome.tabs,
      query: async () => [
        { id: 9, title: 'Other', url: 'https://other.example/' },
      ],
    },
  });
  await click('Pick a date');
  await click('Back to snooze times');
  await click('Recurring');
  await click('Snooze tab');
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
  expect(stored[0]).toMatchObject({
    url: page.url,
    title: 'Read again',
    note: 'Compare prices',
    isRecurring: true,
  });
});
it('starts a short delay at click time even after its original preview expired', async () => {
  vi.setSystemTime(new Date(2026, 11, 12, 8, 0, 40));
  await click('Quick break');
  expect(stored[0]?.wakeTime).toBe(Date.now() + 36000);
  expect(alarm).toHaveBeenCalledWith(`snoozed-tab-${stored[0].id}`, {
    when: Date.now() + 36000,
  });
});

it('saves a fractional-hour preset as a repeatable millisecond delay', async () => {
  await click('Tea break');
  expect(lastSnooze).toEqual({ delayMs: 432_000 });
  expect(stored[0].wakeTime).toBe(Date.now() + 432_000);
  expect(alarm).toHaveBeenCalledWith(`snoozed-tab-${stored[0].id}`, {
    when: stored[0].wakeTime,
  });

  // A retry with the original close receipt must not schedule a second alarm.
  vi.setSystemTime(Date.now() + 1_000);
  await reopenPopup();
  await click('Tea break');
  expect(chrome.tabs.remove).toHaveBeenCalledTimes(2);
  expect(alarm).toHaveBeenCalledTimes(1);
  expect(stored).toHaveLength(1);

  // Simulate the tab closing and clearing its receipt before the next snooze.
  session = {};
  vi.setSystemTime(Date.now() + 60_000);
  await reopenPopup();
  await click('Repeat last snooze');
  expect(stored).toHaveLength(2);
  expect(stored[1].wakeTime).toBe(Date.now() + 432_000);
});

it('starts a full delay at keypress and keeps the draft', async () => {
  await editDraft();
  vi.setSystemTime(new Date(2026, 11, 12, 8, 0, 40));
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
  });
  expect(stored[0].wakeTime).toBe(Date.now() + 3600000);
  expect(lastSnooze).toEqual({ delayMs: 3600000 });
  expect(stored[0]).toMatchObject({
    title: 'Read again',
    note: 'Compare prices',
  });
});
it('clears drafts on request', async () => {
  await editDraft();
  await click('Edit title and note');
  await click('Clear');
  await click('Done');
  await click('In 1 hour');
  expect(stored[0].title).toBe(page.title);
  expect(stored[0].note).toBeUndefined();
});

it('repeats a duration from this click with the current page and no previous metadata', async () => {
  lastSnooze = { delayMs: 1800000, title: 'Private', note: 'Other page' };
  await reopenPopup();
  expect(host.textContent).toContain('30 min');
  vi.setSystemTime(new Date(2026, 11, 12, 8, 24));
  await click('Repeat last snooze');
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({
    url: page.url,
    title: page.title,
    wakeTime: new Date(2026, 11, 12, 8, 54).getTime(),
  });
  expect(stored[0].note).toBeUndefined();
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
});
it('repeats even if the duration preview has elapsed, ignoring edits to this draft', async () => {
  lastSnooze = { delayMs: 1800000 };
  await reopenPopup();
  await editDraft();
  vi.setSystemTime(new Date(2026, 11, 12, 8, 41));
  await click('Repeat last snooze');
  expect(stored[0]).toMatchObject({
    title: page.title,
    wakeTime: new Date(2026, 11, 12, 9, 11).getTime(),
  });
  expect(stored[0].note).toBeUndefined();
});

it('drops an expired fixed choice and leaves the picker available', async () => {
  lastSnooze = { wakeTime: new Date(2026, 11, 12, 8, 30).getTime() };
  await reopenPopup();
  vi.setSystemTime(new Date(2026, 11, 12, 8, 30));
  await click('Repeat last snooze');
  expect(sendMessage).not.toHaveBeenCalled();
  expect(chrome.tabs.remove).not.toHaveBeenCalled();
  expect(host.textContent).not.toContain('Repeat last snooze');
  expect(host.textContent).toContain('Pick a date');
});

it('offers Not now on a returned tab and snoozes just that page for an hour', async () => {
  const returned = {
    id: 45,
    url: page.url,
    title: 'Train tickets',
    note: 'Pick aisle seats',
    openedAt: Date.now(),
  };
  selected = [page, second];
  session['returned:7'] = { ...returned, url: 'https://other.example/' };
  await reopenPopup();
  expect(host.textContent).not.toContain('Not now');
  session['returned:7'] = returned;
  await reopenPopup();
  expect(host.textContent).toContain(returned.title);
  expect(host.textContent).toContain(returned.note);
  await click('Not now');
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({
    url: page.url,
    title: returned.title,
    note: returned.note,
    wakeTime: new Date(2026, 11, 12, 9).getTime(),
  });
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
  expect(chrome.tabs.remove).not.toHaveBeenCalledWith(second.id);
});

it('never carries the draft to a new popup', async () => {
  await editDraft();
  await act(async () => root.unmount());
  root = createRoot(host);
  vi.stubGlobal('chrome', {
    ...chrome,
    tabs: {
      ...chrome.tabs,
      query: async () => [
        { id: 8, title: 'Other', url: 'https://other.example/' },
      ],
    },
  });
  await act(async () => {
    root.render(<Popup />);
  });
  await click('In 1 hour');
  expect(stored[0].title).toBe('Other');
  expect(stored[0].note).toBeUndefined();
});

it('keeps the tab open if the original page has changed', async () => {
  vi.mocked(chrome.tabs.get).mockResolvedValueOnce({
    ...page,
    url: 'https://other.example/',
  } as chrome.tabs.Tab);
  await click('In 1 hour');
  expect(sendMessage).not.toHaveBeenCalled();
  expect(chrome.tabs.remove).not.toHaveBeenCalled();
  expect(host.querySelector('[role=alert]')?.textContent).toContain(
    'The page changed'
  );
});

it('confirms the count and wake time before snoozing selected tabs, with their own titles and notes', async () => {
  selected = [page, second];
  await reopenPopup();
  expect(host.textContent).toContain('2 selected');
  await editDraft();
  await click('In 1 hour');
  const confirm = host.querySelector('dialog[open]');
  expect(confirm?.textContent).toContain('2 tabs');
  expect(confirm?.textContent).toContain('09:00');
  expect(confirm?.textContent).toContain('only to this tab');
  expect(sendMessage).not.toHaveBeenCalled();
  expect(chrome.tabs.remove).not.toHaveBeenCalled();
  vi.setSystemTime(new Date(2026, 11, 12, 8, 0, 40));
  await click('Snooze 2 tabs');
  expect(sendMessage).toHaveBeenCalledTimes(1);
  const wakeTime = Date.now() + 3600000;
  expect(lastSnooze).toEqual({ delayMs: 3600000 });
  expect(stored).toMatchObject([
    { title: 'Read again', note: 'Compare prices', url: page.url, wakeTime },
    { title: second.title, url: second.url, wakeTime },
  ]);
  expect(stored[1].note).toBeUndefined();
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
  expect(chrome.tabs.remove).toHaveBeenCalledWith(second.id);
});

it('keeps the active tab option when another selected page cannot be saved', async () => {
  selected = [page, { ...second, url: 'about:blank' }];
  await reopenPopup();
  await click('In 1 hour');
  expect(host.querySelector('dialog [role=alert]')?.textContent).toContain(
    'cannot be snoozed'
  );
  await click('Snooze 2 tabs');
  expect(sendMessage).not.toHaveBeenCalled();
  await click('This tab only');
  expect(stored).toHaveLength(1);
  expect(stored[0].url).toBe(page.url);
  expect(chrome.tabs.remove).not.toHaveBeenCalledWith(second.id);
});

it('ignores a stale context-menu target when Snoozr opens on the active page', async () => {
  vi.stubGlobal('chrome', {
    ...chrome,
    storage: {
      ...chrome.storage,
      local: {
        ...chrome.storage.local,
        get: async () => ({ contextMenuTabId: second.id, snoozedTabs: stored }),
        remove: vi.fn(),
      },
    },
  });
  await reopenPopup();
  await click('In 1 hour');
  expect(stored.map((t) => t.url)).toEqual([page.url]);
  expect(chrome.tabs.remove).not.toHaveBeenCalledWith(second.id);
});

async function choose(label: string, value: string) {
  const select = Array.from(host.querySelectorAll('select')).find(
    (el) =>
      el.getAttribute('aria-label') === label ||
      el.closest('label')?.textContent?.trim().startsWith(label)
  );
  if (!select) throw new Error(`Missing select: ${label}`);
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
it('snoozes for four hours at a time and shows the exact first alarm', async () => {
  await click('Recurring');
  await choose('Repeat', 'hourly');
  expect(host.textContent).toContain('Next: Sat, Dec 12 at 09:00');
  await choose('Every', '4');
  expect(host.textContent).toContain('Next: Sat, Dec 12 at 12:00');
  await click('Snooze tab');
  const wakeTime = new Date(2026, 11, 12, 12).getTime();
  expect(stored[0]).toMatchObject({
    wakeTime,
    isRecurring: true,
    recurrencePattern: { type: 'hourly', intervalHours: 4 },
  });
  expect(alarm).toHaveBeenCalledWith(`snoozed-tab-${stored[0].id}`, {
    when: wakeTime,
  });
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
});

it('previews workdays, rejects reversed hours and keeps the selected window for a batch', async () => {
  selected = [page, second];
  await reopenPopup();
  await click('Recurring');
  await choose('Repeat', 'hourly');
  await choose('Every', '4');
  const toggle = async (label: string) => {
    const field = Array.from(host.querySelectorAll('label')).find((el) =>
      el.textContent?.includes(label)
    );
    const input = field?.querySelector('input');
    if (!input) throw new Error(`Missing switch: ${label}`);
    await act(async () => input.click());
  };
  await toggle('Weekdays only');
  await toggle('Active hours');
  await choose('Through hours', '08');
  expect(host.textContent).toContain(
    'Choose an end time after the start time.'
  );
  expect(
    host.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled
  ).toBe(true);
  await choose('Through hours', '17');
  expect(host.textContent).toContain('Next: Mon, Dec 14 at 09:00');
  await click('Snooze tab');
  await click('Snooze 2 tabs');
  expect(stored).toHaveLength(2);
  stored.forEach((item) =>
    expect(item).toMatchObject({
      wakeTime: new Date(2026, 11, 14, 9).getTime(),
      recurrencePattern: {
        type: 'hourly',
        intervalHours: 4,
        weekdaysOnly: true,
        activeHours: { start: '09:00', end: '17:00' },
      },
    })
  );
});

it('starts the first hourly interval at confirmation, not when the popup opened', async () => {
  selected = [page, second];
  await reopenPopup();
  await click('Recurring');
  await choose('Repeat', 'hourly');
  await click('Snooze tab');
  vi.setSystemTime(new Date(2026, 11, 12, 8, 2, 45));
  await click('Snooze 2 tabs');
  expect(stored.map((item) => item.wakeTime)).toEqual([
    new Date(2026, 11, 12, 9, 2, 45).getTime(),
    new Date(2026, 11, 12, 9, 2, 45).getTime(),
  ]);
});

it('confirms even a one-tab window and lets Cancel leave it untouched', async () => {
  await act(async () =>
    host.querySelector<HTMLInputElement>('input[value="window"]')!.click()
  );
  await click('In 1 hour');
  expect(host.querySelector('dialog')?.textContent).toContain(
    'This window will close.'
  );
  await click('Cancel');
  expect(sendMessage).not.toHaveBeenCalled();
  await click('In 1 hour');
  await click('Snooze window');
  expect(stored).toMatchObject([{ url: page.url, layout: { window: true } }]);
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
});

it('does not snooze a group without permission and keeps This tab one click', async () => {
  const request = vi.fn(async () => false);
  vi.stubGlobal('chrome', {
    ...chrome,
    permissions: { request },
    tabs: { ...chrome.tabs, query: async () => [{ ...page, groupId: 1 }] },
  });
  await reopenPopup();
  await act(async () =>
    host.querySelector<HTMLInputElement>('input[value="group"]')!.click()
  );
  await click('Tomorrow night');
  expect(request).not.toHaveBeenCalled();
  await click('Snooze group');
  expect(request).toHaveBeenCalledWith({ permissions: ['tabGroups'] });
  expect(stored).toEqual([]);
  expect(chrome.tabs.remove).not.toHaveBeenCalled();
  await act(async () =>
    host.querySelector<HTMLInputElement>('input[value="tab"]')!.click()
  );
  await click('Tomorrow night');
  expect(stored).toMatchObject([
    { wakeTime: new Date(2026, 11, 13, 18).getTime() },
  ]);
  expect(request).toHaveBeenCalledOnce();
});

it('repeats a series on this page, not the previous title or note', async () => {
  const recurrencePattern = { type: 'weekly', daysOfWeek: [1], time: '14:30' };
  lastSnooze = { recurrencePattern, note: 'private' };
  await reopenPopup();
  await click('Repeat last snooze');
  expect(stored).toMatchObject([
    {
      title: page.title,
      url: page.url,
      isRecurring: true,
      recurrencePattern,
      wakeTime: new Date(2026, 11, 14, 14, 30).getTime(),
    },
  ]);
  expect(stored[0].note).toBeUndefined();
});
