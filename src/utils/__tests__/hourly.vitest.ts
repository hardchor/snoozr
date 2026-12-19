import { expect, it } from 'vitest';

import { nextOccurrence } from '../recurrence';
import { DEFAULT_SETTINGS as settings } from '../settings';
import { parseBackup } from '../snoozes';

const everyFour = { type: 'hourly' as const, intervalHours: 4 };

it('starts a full interval from now and keeps a five-hour rhythm across midnight', () => {
  const start = new Date(2026, 11, 14, 22, 15);
  expect(nextOccurrence(everyFour, start, settings)).toBe(
    new Date(2026, 11, 15, 2, 15).getTime()
  );
  const five = { ...everyFour, intervalHours: 5 };
  expect(
    nextOccurrence(five, new Date(2026, 11, 15, 10), settings, start.getTime())
  ).toBe(new Date(2026, 11, 15, 13, 15).getTime());
});

const workday = {
  ...everyFour,
  activeHours: { start: '09:15', end: '17:15' },
  weekdaysOnly: true,
};

it('uses local slots through the last minute, then starts again on a workday', () => {
  const friday = (hour: number, minute: number) =>
    new Date(2026, 11, 18, hour, minute);
  expect(nextOccurrence(workday, friday(9, 14), settings)).toBe(
    friday(9, 15).getTime()
  );
  expect(nextOccurrence(workday, friday(9, 15), settings)).toBe(
    friday(13, 15).getTime()
  );
  expect(nextOccurrence(workday, friday(14, 30), settings)).toBe(
    friday(17, 15).getTime()
  );
  expect(nextOccurrence(workday, friday(17, 15), settings)).toBe(
    new Date(2026, 11, 21, 9, 15).getTime()
  );
  expect(
    nextOccurrence(workday, friday(17, 15), { ...settings, startOfWeek: 0 })
  ).toBe(new Date(2026, 11, 20, 9, 15).getTime());
});

it('skips weekend ticks without resetting an unrestricted interval and includes the end date', () => {
  const pattern = {
    ...everyFour,
    weekdaysOnly: true,
    endDate: Date.UTC(2026, 11, 21),
  };
  const last = new Date(2026, 11, 18, 22, 30);
  expect(nextOccurrence(pattern, last, settings)).toBe(
    new Date(2026, 11, 21, 2, 30).getTime()
  );
  expect(
    nextOccurrence(pattern, new Date(2026, 11, 21, 22, 30), settings)
  ).toBeNull();
  expect(
    nextOccurrence(
      { ...workday, endDate: Date.UTC(2026, 11, 18) },
      last,
      settings
    )
  ).toBeNull();
});

it('skips missing local slots and does not replay a repeated clock hour', () => {
  const pattern = {
    ...everyFour,
    intervalHours: 1,
    activeHours: { start: '02:30', end: '02:45' },
  };
  const spring = new Date(2026, 2, 29, 2, 30);
  const next = spring.getHours() === 2 ? spring : new Date(2026, 2, 30, 2, 30);
  expect(nextOccurrence(pattern, new Date(2026, 2, 29, 1), settings)).toBe(
    next.getTime()
  );
  expect(nextOccurrence(pattern, new Date(2026, 9, 25, 2, 30), settings)).toBe(
    new Date(2026, 9, 26, 2, 30).getTime()
  );
});

it('restores valid hourly backups and skips broken intervals and windows', () => {
  const pattern = { ...workday, endDate: Date.UTC(2026, 11, 21) };
  const entry = {
    id: 8,
    createdAt: 1,
    wakeTime: new Date(2026, 11, 18, 9, 15).getTime(),
    url: 'https://example.org/',
    isRecurring: true,
    note: 'Check the queue',
    recurrencePattern: pattern,
  };
  const invalid = [
    ...[0, -1, 1.5, 25, '4', null, undefined].map((intervalHours) => ({
      intervalHours,
    })),
    { activeHours: { start: '09:00', end: '09:00' } },
    { activeHours: { start: '18:00', end: '09:00' } },
    { activeHours: { start: '09:00', end: '24:00' } },
    { activeHours: {} },
    { activeHours: null },
    { weekdaysOnly: 'false' },
  ].map((fields) => ({
    ...entry,
    recurrencePattern: { ...pattern, ...fields },
  }));
  expect(parseBackup({ snoozedTabs: [entry, ...invalid] })).toEqual({
    tabs: [entry],
    skipped: invalid.length,
  });
});
