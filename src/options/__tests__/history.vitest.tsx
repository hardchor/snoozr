// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import Options from '../Options';

const host = document.createElement('div');
let root: ReturnType<typeof createRoot>;
const sendMessage = vi.fn();
const open = vi.fn();
const page = {
  id: 12,
  url: 'https://example.org/timetable',
  title: 'Book train',
  note: 'Check the return fare',
  openedAt: new Date(2026, 8, 21, 12, 15).getTime(),
};
const listeners = new Set<(changes: object, area: string) => void>();
let local: Record<string, unknown>;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  window.history.replaceState(null, '', '#history');
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: sendMessage.mockReset().mockResolvedValue({ ok: true }),
      getManifest: () => ({ version: '1' }),
    },
    tabs: { create: open.mockReset().mockResolvedValue({}) },
    storage: {
      local: { get: async () => local },
      sync: { get: (_: unknown, cb: (v: object) => void) => cb({}) },
      onChanged: {
        addListener: listeners.add.bind(listeners),
        removeListener: listeners.delete.bind(listeners),
      },
    },
  });
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function show(data: Record<string, unknown>) {
  local = data;
  await act(async () => root.render(<Options />));
}
async function click(selector: string) {
  await act(async () => host.querySelector<HTMLElement>(selector)!.click());
}

it('keeps history off until the user opts in on this profile', async () => {
  await show({ reopenedTabs: [page] });
  expect(host.querySelector('nav [aria-current]')?.textContent).toBe('History');
  expect(host.textContent).toContain('50');
  expect(host.textContent).toContain('this browser profile');
  expect(host.textContent).not.toContain(page.title);
  const toggle = host.querySelector<HTMLInputElement>('[type=checkbox]')!;
  expect(toggle.checked).toBe(false);
  await click('[type=checkbox]');
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
    snooze: { type: 'setHistory', enabled: true },
  });
});

async function update(data: object, area = 'local') {
  if (area === 'local') Object.assign(local, data);
  const changes = Object.fromEntries(
    Object.entries(data).map(([key, newValue]) => [key, { newValue }])
  );
  await act(async () => listeners.forEach((listen) => listen(changes, area)));
}

it('lists successful returns as they arrive, opens a copy and reflects a clear in another window', async () => {
  await show({
    historyEnabled: true,
    snoozedTabs: [{ ...page, title: 'Active tab' }],
  });
  expect(host.textContent).not.toContain('Active tab');
  await update({ reopenedTabs: [page] }, 'sync');
  expect(host.querySelector('li')).toBeNull();
  await update({ reopenedTabs: [page] });
  const row = host.querySelector('li')!;
  expect(row.textContent).toContain(page.title);
  expect(row.textContent).toContain(page.note);
  expect(row.querySelector('time')?.dateTime).toBe(
    new Date(page.openedAt).toISOString()
  );
  await click('[aria-label="Open Book train"]');
  expect(open).toHaveBeenCalledExactlyOnceWith({ url: page.url });
  expect(sendMessage).not.toHaveBeenCalled();
  await update({ reopenedTabs: [] });
  expect(host.textContent).not.toContain(page.title);
});

it.each([
  ['Clear history', { type: 'clearHistory' }],
  ['Save history', { type: 'setHistory', enabled: false }],
] as const)(
  'confirms before %s removes history and reports a failed save',
  async (action, command) => {
    await show({ historyEnabled: true, reopenedTabs: [page] });
    const control =
      action === 'Clear history'
        ? '[aria-label="Clear history"]'
        : '[type=checkbox]';
    await click(control);
    expect(host.querySelector('dialog')?.textContent).toContain('snoozed tabs');
    await click('dialog [aria-label="Close"]');
    expect(sendMessage).not.toHaveBeenCalled();
    await click(control);
    sendMessage.mockResolvedValueOnce({ ok: false });
    await click('dialog button.danger');
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ snooze: command });
    expect(host.querySelector('[role=alert]')?.textContent).toContain(
      'Could not'
    );
    expect(host.textContent).toContain(page.title);
  }
);

it('snoozes a returned page once at the chosen time and leaves failed attempts editable', async () => {
  vi.setSystemTime(new Date(2026, 8, 21, 14, 30));
  await show({ historyEnabled: true, reopenedTabs: [page] });
  await click('[aria-label="Snooze again: Book train"]');
  await click('dialog [aria-label="Add 15 minutes"]');
  sendMessage.mockResolvedValueOnce({ ok: false });
  await click('dialog button[type=submit]');
  expect(host.querySelector('dialog [role=alert]')?.textContent).toContain(
    'Could not'
  );
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
    snooze: {
      type: 'resnooze',
      id: page.id,
      wakeTime: new Date(2026, 8, 22, 14, 45).getTime(),
    },
  });
  await click('dialog button[type=submit]');
  expect(host.querySelector('dialog')).toBeNull();
  expect(host.querySelector('[role=status]')?.textContent).toContain(
    'Snoozed again'
  );
});
