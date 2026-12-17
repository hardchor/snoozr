// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SnoozedTab } from '../../types';
import { DEFAULT_SNOOZE_PRESETS } from '../../utils/presets';
import Popup from '../Popup';

let stored: SnoozedTab[];
const alarm = vi.fn();
const sendMessage = vi.fn();
const page = { id: 7, url: 'https://example.org/', title: 'Original' };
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
        id === page.id ? page : { id, url: 'https://other.example/' }
      ),
      query: async () => [page],
    },
    storage: {
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      local: {
        get: async () => ({ snoozedTabs: stored }),
        set: async (data: { snoozedTabs: SnoozedTab[] }) => {
          stored = data.snoozedTabs;
        },
      },
      sync: {
        get: (_: unknown, cb: (v: object) => void) =>
          cb({
            snoozePresets: [
              ...DEFAULT_SNOOZE_PRESETS,
              {
                id: 'quick',
                kind: 'relative',
                titleTemplate: 'Quick break',
                relative: { hours: 0.01 },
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
  expect(button?.title).toContain(wake.toLocaleString());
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

it('starts a full delay at keypress and keeps the draft', async () => {
  await editDraft();
  vi.setSystemTime(new Date(2026, 11, 12, 8, 0, 40));
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
  });
  expect(stored[0].wakeTime).toBe(Date.now() + 3600000);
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
