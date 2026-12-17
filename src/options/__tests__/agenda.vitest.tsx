// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SnoozedTab } from '../../types';
import { DEFAULT_SETTINGS } from '../../utils/settings';
import ManageSnoozedTabs from '../ManageSnoozedTabs';

const sendMessage = vi.fn();
const host = document.createElement('div');
let root: ReturnType<typeof createRoot>;
const tab = {
  title: 'Read',
  url: 'https://example.org/article',
  id: 1,
  createdAt: Date.now(),
  wakeTime: Date.now() + 3600000,
};
const tabs: SnoozedTab[] = [
  tab,
  { ...tab, id: 2, title: 'Review', wakeStatus: 'failed' },
  {
    ...tab,
    id: 3,
    title: 'Compare',
    note: 'check budget',
    wakeStatus: 'uncertain',
  },
];
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: sendMessage.mockReset().mockResolvedValue({ ok: true }),
    },
  });
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root.render(<ManageSnoozedTabs tabs={tabs} settings={DEFAULT_SETTINGS} />)
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
it('shows missed pages before the schedule and retries only the chosen page', async () => {
  expect(host.querySelector('h2')?.textContent).toContain('Needs attention');
  expect(host.textContent).toContain('Check your open tabs');
  expect(host.textContent).toContain(tab.url);
  expect(host.querySelector('[aria-label="Edit Review"]')).toBeNull();
  const retry = host.querySelector<HTMLButtonElement>(
    '[aria-label="Retry Review"]'
  )!;
  await act(async () => retry.click());
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
    snooze: { type: 'wake', id: 2 },
  });
});
it('focuses search with slash and finds matching notes', async () => {
  const search = host.querySelector('input[type=search]')!;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }));
  expect(document.activeElement).toBe(search);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set?.call(search, 'budget');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(host.querySelectorAll('li')).toHaveLength(1);
  expect(host.querySelector('li')?.textContent).toContain('Compare');
});

it('does not overwrite a changed repeat pattern with the same upcoming time', async () => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  const renderRepeat = async (daysOfWeek: number[]) => {
    const repeat: SnoozedTab = {
      ...tab,
      isRecurring: true,
      recurrencePattern: { type: 'weekly', daysOfWeek, time: '09:00' },
    };
    await act(async () =>
      root.render(
        <ManageSnoozedTabs tabs={[repeat]} settings={DEFAULT_SETTINGS} />
      )
    );
  };
  await renderRepeat([1, 3]);
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[aria-label="Edit Read"]')!.click()
  );
  await renderRepeat([1, 3, 5]);
  await act(async () =>
    host.querySelector<HTMLButtonElement>('dialog [type=submit]')!.click()
  );
  expect(sendMessage).not.toHaveBeenCalled();
  expect(host.querySelector('[role=alert]')?.textContent).toContain(
    'This snooze changed'
  );
});
