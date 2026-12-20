import { expect, it } from 'vitest';

import { twelveHour } from '../clock';
import { regionalWeek } from '../settings';

it.each([
  ['en-US', true, 0, 1, 6],
  ['en-GB', false, 1, 1, 6],
  ['de-DE', false, 1, 1, 6],
  ['he-IL', false, 0, 0, 5],
  ['fr-CA', false, 0, 1, 6],
] as const)(
  'uses the regional calendar and workweek independently: %s',
  (locale, twelve, calendarStart, startOfWeek, startOfWeekend) => {
    expect(regionalWeek(locale)).toEqual({
      calendarStart,
      startOfWeek,
      startOfWeekend,
    });
    expect(twelveHour('auto', locale)).toBe(twelve);
    expect(twelveHour('12', locale)).toBe(true);
    expect(twelveHour('24', locale)).toBe(false);
  }
);
