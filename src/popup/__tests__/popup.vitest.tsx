// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SnoozedTab } from '../../types';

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
      el.getAttribute('aria-label') === label ||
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
    tabs: { remove: vi.fn(), query: async () => [page] },
    storage: {
      local: {
        get: async () => ({ snoozedTabs: stored }),
        set: async (data: { snoozedTabs: SnoozedTab[] }) => {
          stored = data.snoozedTabs;
        },
      },
      sync: { get: (_: unknown, cb: (v: object) => void) => cb({}) },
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
  if (host.querySelector('[aria-label="Back to main menu"]'))
    await click('Back to main menu');
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('sends the displayed Saturday 09:00 preset to the worker', async () => {
  const button = Array.from(host.querySelectorAll('button')).find((el) =>
    el.textContent?.includes('This Weekend')
  );
  const wake = new Date(2026, 11, 12, 9);
  expect(button?.textContent).toContain(
    wake.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  );
  await act(async () => button?.click());
  expect(stored[0].wakeTime).toBe(wake.getTime());
  expect(alarm).toHaveBeenCalledWith(`snoozed-tab-${stored[0].id}`, {
    when: wake.getTime(),
  });
});

async function editDraft() {
  const dialog = host.querySelector('dialog')!;
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
  };
  await click('Edit title and note');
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
  await click('Pick a Date/Time');
  await click('Snooze until selected time');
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
  await click('Pick a Date/Time');
  await click('Back to main menu');
  await click('Recurring Snooze');
  await click('Set Recurring Snooze');
  expect(chrome.tabs.remove).toHaveBeenCalledWith(page.id);
  expect(stored[0]).toMatchObject({
    url: page.url,
    title: 'Read again',
    note: 'Compare prices',
    isRecurring: true,
  });
});
it('saves preset changes and clears drafts on request', async () => {
  await editDraft();
  await click('Later');
  expect(stored[0]).toMatchObject({
    title: 'Read again',
    note: 'Compare prices',
  });
  await click('Edit title and note');
  await click('Clear');
  await click('Later');
  expect(stored[1].title).toBe(page.title);
  expect(stored[1].note).toBeUndefined();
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
  await click('Later');
  expect(stored[0].title).toBe('Other');
  expect(stored[0].note).toBeUndefined();
});
