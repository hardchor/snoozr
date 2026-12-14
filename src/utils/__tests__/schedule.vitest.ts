import { expect, it } from 'vitest';

import { nextDayForDatetimeLocal } from '../datetime';
import { buildPresetTitle, calculatePresetWakeTime } from '../presets';
import { calculateNextWakeTime } from '../recurrence';
import { DEFAULT_SETTINGS as settings } from '../settings';

it('includes today for weekdays and weekly, respecting custom workweeks', async () => {
  const monday = new Date(2026, 11, 14, 8);
  const today = new Date(2026, 11, 14, 9).getTime();
  const weekdays = { type: 'weekdays' as const, time: '09:00' };
  expect(await calculateNextWakeTime(weekdays, monday, settings)).toBe(today);
  expect(
    await calculateNextWakeTime(
      { type: 'weekly', daysOfWeek: [1, 2, 3, 4, 5], time: '09:00' },
      monday,
      settings
    )
  ).toBe(today);
  expect(await calculateNextWakeTime(weekdays, new Date(today), settings)).toBe(
    new Date(2026, 11, 15, 9).getTime()
  );
  expect(
    await calculateNextWakeTime(weekdays, monday, {
      ...settings,
      startOfWeek: 2,
    })
  ).toBe(new Date(2026, 11, 15, 9).getTime());
});
it('uses the last day in shorter months and includes only the selected final date', async () => {
  const monthly = {
    type: 'monthly' as const,
    time: '09:00',
    dayOfMonth: 31,
    endDate: Date.UTC(2026, 1, 28),
  };
  const feb = new Date(2026, 1, 28, 9);
  expect(
    await calculateNextWakeTime(monthly, new Date(2026, 0, 31, 9), settings)
  ).toBe(feb.getTime());
  expect(await calculateNextWakeTime(monthly, feb, settings)).toBeNull();
  expect(
    await calculateNextWakeTime(
      { ...monthly, endDate: undefined },
      feb,
      settings
    )
  ).toBe(new Date(2026, 2, 31, 9).getTime());
});

it.each([
  [2, 8],
  [2, 29],
  [9, 25],
  [10, 1],
])('keeps 09:00 on local clock change dates %s/%s', async (month, day) => {
  const before = new Date(2026, month, day - 1, 9);
  const after = new Date(2026, month, day, 9);
  expect(
    await calculateNextWakeTime(
      { type: 'daily', time: '09:00' },
      before,
      settings
    )
  ).toBe(after.getTime());
  expect(nextDayForDatetimeLocal(before.getTime())).toMatch(/T09:00$/);
  expect(
    calculatePresetWakeTime(
      {
        id: 'day',
        kind: 'relative',
        relative: { hours: 24 },
        titleTemplate: '24 hours',
      },
      settings,
      before.getTime()
    )
  ).toBe(before.getTime() + 86400000);
});

it('labels today’s weekend before 09:00 and rolls forward at 09:00', () => {
  const weekend = {
    id: 'weekend',
    kind: 'rule' as const,
    rule: 'weekend' as const,
    titleTemplate: 'This Weekend',
  };
  expect(
    buildPresetTitle(weekend, settings, new Date(2026, 11, 12, 8).getTime())
  ).toBe('This Weekend');
  expect(
    calculatePresetWakeTime(
      weekend,
      settings,
      new Date(2026, 11, 12, 9).getTime()
    )
  ).toBe(new Date(2026, 11, 19, 9).getTime());
});

it('rejects invalid times and a candidate after the last date', async () => {
  await Promise.all(
    ['', '24:00', '13:72', 'abc'].map(async (time) => {
      expect(
        await calculateNextWakeTime(
          { type: 'daily', time },
          new Date(2026, 11, 14),
          settings
        )
      ).toBeNull();
    })
  );
  expect(
    await calculateNextWakeTime(
      {
        type: 'weekly',
        daysOfWeek: [2],
        time: '09:00',
        endDate: Date.UTC(2026, 11, 14),
      },
      new Date(2026, 11, 14, 8),
      settings
    )
  ).toBeNull();
});
