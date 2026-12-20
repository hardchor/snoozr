// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RecurrencePattern } from '../../types';
import { DEFAULT_SETTINGS } from '../../utils/settings';
import useNextWake from '../../utils/useNextWake';
import OneTimeSnoozeFields from '../OneTimeSnoozeFields';
import RecurrenceFields from '../RecurrenceFields';

describe('snooze editors', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 14, 9, 10));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  function button(label: string) {
    const target = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${label}"]`
    );
    if (!target) throw new Error(`Missing button: ${label}`);
    return target;
  }
  it('keeps the selected local time when choosing a day in a new year', async () => {
    function Calendar() {
      const [value, setValue] = useState('2026-12-15T17:08');
      return (
        <>
          <OneTimeSnoozeFields
            startOfWeek={1}
            value={value}
            onChange={setValue}
          />
          <output>{value}</output>
        </>
      );
    }
    await act(() => root.render(<Calendar />));
    expect(button('Sunday, December 13, 2026').disabled).toBe(true);
    expect(button('Previous month').disabled).toBe(true);
    await act(() => button('Next month').click());
    expect(container.textContent).toContain('Choose a day');
    expect(container.querySelector('output')?.textContent).not.toContain(
      '2026-12-15'
    );
    await act(() => button('Friday, January 15, 2027').click());
    expect(container.querySelector('output')?.textContent).toBe(
      '2027-01-15T17:08'
    );
  });
  it('moves the calendar with the time when nudging across midnight', async () => {
    function Calendar() {
      const [value, setValue] = useState('2026-12-31T23:52');
      return (
        <>
          <OneTimeSnoozeFields
            startOfWeek={1}
            value={value}
            onChange={setValue}
          />
          <output>{value}</output>
        </>
      );
    }
    await act(() => root.render(<Calendar />));
    await act(() => button('Add 15 minutes').click());
    expect(container.querySelector('output')?.textContent).toBe(
      '2027-01-01T00:07'
    );
    expect(container.querySelector('h3')?.textContent).toBe('January 2027');
    expect(button('Friday, January 1, 2027').getAttribute('aria-pressed')).toBe(
      'true'
    );
    await act(() => button('Subtract 15 minutes').click());
    expect(container.querySelector('output')?.textContent).toBe(
      '2026-12-31T23:52'
    );
  });
  it('keeps the selected time when a weekday is toggled and updates the next occurrence', async () => {
    function Repeats() {
      const [pattern, setPattern] = useState<RecurrencePattern>({
        type: 'daily',
        time: '14:30',
      });
      const result = useNextWake(pattern, DEFAULT_SETTINGS);
      return (
        <RecurrenceFields
          pattern={pattern}
          onChange={setPattern}
          result={result}
          settings={{ ...DEFAULT_SETTINGS, clock: '24' }}
        />
      );
    }

    await act(() => root.render(<Repeats />));
    expect(container.textContent).toContain('Next: Mon, Dec 14 at 14:30');
    await act(() => button('Monday').click());
    expect(button('Monday').getAttribute('aria-pressed')).toBe('false');
    expect(container.textContent).toContain('Next: Tue, Dec 15 at 14:30');
    await [
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ].reduce(async (previous, day) => {
      await previous;
      await act(() => button(day).click());
    }, Promise.resolve());
    expect(container.textContent).toContain('Select at least one day.');
    expect(container.textContent).not.toContain('Next:');
  });
});
