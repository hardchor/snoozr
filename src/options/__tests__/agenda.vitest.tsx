// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { HourlyPattern, SnoozedTab } from '../../types';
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
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('chrome', {
    storage: { local: { get: async () => ({}) } },
    runtime: {
      sendMessage: sendMessage.mockReset().mockResolvedValue({ ok: true }),
    },
  });
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <ManageSnoozedTabs
        tabs={tabs}
        settings={{ ...DEFAULT_SETTINGS, clock: '24' }}
      />
    )
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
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
it('shows the worker’s retry guidance when Wake now fails', async () => {
  const error =
    'Could not schedule the next repeat. Your original snooze is unchanged. Try again.';
  sendMessage.mockResolvedValueOnce({ ok: false, error });
  const button = host.querySelector<HTMLButtonElement>('button.wake')!;
  await act(async () => button.click());
  expect(host.querySelector('[role=status]')?.textContent).toContain(error);
  expect(button.disabled).toBe(false);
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
  const renderRepeat = async (daysOfWeek: number[]) => {
    const repeat: SnoozedTab = {
      ...tab,
      isRecurring: true,
      recurrencePattern: { type: 'weekly', daysOfWeek, time: '09:00' },
    };
    await act(async () =>
      root.render(
        <ManageSnoozedTabs
          tabs={[repeat]}
          settings={{ ...DEFAULT_SETTINGS, clock: '24' }}
        />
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

async function editHourly(wake: Date, options: Partial<HourlyPattern> = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 14, 10, 5));
  const recurrencePattern: HourlyPattern = {
    type: 'hourly',
    intervalHours: 4,
    ...options,
  };
  const item = {
    ...tab,
    isRecurring: true,
    note: 'Read the report',
    recurrencePattern,
    wakeTime: wake.getTime(),
  };
  await act(async () =>
    root.render(
      <ManageSnoozedTabs
        tabs={[item]}
        settings={{ ...DEFAULT_SETTINGS, clock: '24' }}
      />
    )
  );
  expect(host.querySelector('li')?.textContent).toContain(
    `Every ${recurrencePattern.intervalHours} hours`
  );
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[aria-label="Edit Read"]')!.click()
  );
  const save = host.querySelector<HTMLButtonElement>('dialog [type=submit]')!;
  return { item, save };
}

async function changeInterval() {
  const select = Array.from(
    host.querySelectorAll<HTMLSelectElement>('dialog select')
  ).find((el) => el.closest('label')?.textContent?.trim().startsWith('Every'))!;
  expect(select.value).toBe('4');
  await act(async () => {
    select.value = '2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

it('edits an hourly interval without dropping its window, note or end date', async () => {
  const { item, save } = await editHourly(new Date(2026, 11, 14, 13), {
    weekdaysOnly: true,
    activeHours: { start: '09:00', end: '17:00' },
    endDate: Date.UTC(2026, 11, 18),
  });
  await changeInterval();
  expect(host.textContent).toContain('Next: Mon, Dec 14 at 11:00');
  await act(async () => save.click());
  expect(sendMessage).toHaveBeenCalledWith({
    snooze: {
      type: 'edit',
      id: 1,
      title: tab.title,
      note: item.note,
      wakeTime: new Date(2026, 11, 14, 11).getTime(),
      recurrencePattern: { ...item.recurrencePattern, intervalHours: 2 },
    },
  });
});

it('keeps the next timed return when only the end date changes', async () => {
  const { item, save } = await editHourly(new Date(2026, 11, 15, 1, 30), {
    intervalHours: 16,
  });
  const date = host.querySelector<HTMLInputElement>('dialog input[type=date]')!;
  const setEnd = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )?.set?.call(date, value);
      date.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await setEnd('2026-12-14');
  expect(save.disabled).toBe(true);
  await setEnd('2026-12-15');
  expect(host.textContent).toContain('Next: Tue, Dec 15 at 01:30');
  await act(async () => save.click());
  expect(sendMessage.mock.calls[0][0].snooze).toMatchObject({
    wakeTime: item.wakeTime,
    recurrencePattern: { endDate: Date.UTC(2026, 11, 15) },
  });
});

it('starts a new interval when the manager saves it', async () => {
  const { save } = await editHourly(new Date(2026, 11, 14, 11, 30));
  await changeInterval();
  vi.setSystemTime(new Date(2026, 11, 14, 10, 5, 45));
  await act(async () => save.click());
  expect(sendMessage.mock.calls[0][0].snooze.wakeTime).toBe(
    new Date(2026, 11, 14, 12, 5, 45).getTime()
  );
});
