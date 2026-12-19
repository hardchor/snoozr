import { HourlyPattern, RecurrencePattern } from '../types';
import { computeWeekdayIndices, formatTimeInputHM } from './datetime';
import { getSnoozrSettings, SnoozrSettings } from './settings';

const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;

export function hourlyError({
  intervalHours,
  activeHours,
  weekdaysOnly,
  endDate,
}: HourlyPattern) {
  if (
    !Number.isInteger(intervalHours) ||
    intervalHours < 1 ||
    intervalHours > 24
  )
    return 'Choose a whole number of hours from 1 to 24.';
  if (activeHours !== undefined) {
    if (
      !activeHours ||
      typeof activeHours.start !== 'string' ||
      typeof activeHours.end !== 'string' ||
      !clockTime.test(activeHours.start) ||
      !clockTime.test(activeHours.end)
    )
      return 'Choose valid active hours.';
    if (activeHours.start >= activeHours.end)
      return 'Choose an end time after the start time.';
  }
  if (weekdaysOnly !== undefined && typeof weekdaysOnly !== 'boolean')
    return 'Choose whether to repeat on weekdays only.';
  if (
    endDate !== undefined &&
    (!Number.isFinite(endDate) || Number.isNaN(new Date(endDate).getTime()))
  )
    return 'Choose a valid end date.';
  return undefined;
}

function pastEnd(date: Date, endDate?: number) {
  return (
    endDate !== undefined &&
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) > endDate
  );
}

function hourlyDays(pattern: HourlyPattern, settings: SnoozrSettings) {
  return pattern.weekdaysOnly
    ? computeWeekdayIndices(settings.startOfWeek, settings.startOfWeekend)
    : undefined;
}

export function allowsHourlyReturn(
  pattern: HourlyPattern,
  now: Date,
  settings: SnoozrSettings
) {
  const days = hourlyDays(pattern, settings);
  if (pastEnd(now, pattern.endDate) || (days && !days.includes(now.getDay())))
    return false;
  const hours = pattern.activeHours;
  const time = formatTimeInputHM(now);
  return !hours || (hours.start <= time && time <= hours.end);
}

function nextHourly(
  pattern: HourlyPattern,
  now: Date,
  settings: SnoozrSettings,
  anchor: number
) {
  const { activeHours, intervalHours } = pattern;
  if (hourlyError(pattern)) return null;
  const days = hourlyDays(pattern, settings);
  if (activeHours) {
    const [hour, minute] = activeHours.start.split(':').map(Number);
    const [last, cutoff] = activeHours.end.split(':').map(Number);
    // A one-day workweek can lose its only slot to a spring clock change.
    for (let day = 0; day <= 14; day += 1) {
      for (
        let h = hour;
        h * 60 + minute <= last * 60 + cutoff;
        h += intervalHours
      ) {
        const date = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + day,
          h,
          minute
        );
        if (pastEnd(date, pattern.endDate)) return null;
        if (
          date > now &&
          date.getHours() === h &&
          date.getMinutes() === minute &&
          (!days || days.includes(date.getDay()))
        )
          return date.getTime();
      }
    }
    return null;
  }
  const step = intervalHours * 3_600_000;
  const ticks = Math.max(0, Math.floor((now.getTime() - anchor) / step) + 1);
  const first = anchor + ticks * step;
  // Skip missed ticks in one jump. Only the workweek filter needs a search.
  for (let i = 0; i <= 14 * 24; i += 1) {
    const date = new Date(first + i * step);
    if (pastEnd(date, pattern.endDate)) return null;
    if (!days || days.includes(date.getDay())) return date.getTime();
  }
  return null;
}

// End dates have always been stored as the UTC encoding of a calendar
// date (YYYY-MM-DD), not as an instant at which alarms must stop.
export function nextOccurrence(
  pattern: RecurrencePattern,
  now: Date,
  settings: SnoozrSettings,
  anchor = now.getTime()
): number | null {
  if (pattern.endDate !== undefined && !Number.isFinite(pattern.endDate))
    return null;
  if (pattern.type === 'hourly')
    return nextHourly(pattern, now, settings, anchor);
  if (!clockTime.test(pattern.time)) return null;
  if (
    pattern.type === 'monthly' &&
    (!Number.isInteger(pattern.dayOfMonth) ||
      Number(pattern.dayOfMonth) < 1 ||
      Number(pattern.dayOfMonth) > 31)
  )
    return null;
  const [hour, minute] = pattern.time.split(':').map(Number);
  const { type, dayOfMonth = 1, endDate } = pattern;
  const eligible =
    type === 'weekdays'
      ? computeWeekdayIndices(settings.startOfWeek, settings.startOfWeekend)
      : pattern.daysOfWeek;
  const monthly = type === 'monthly';
  for (let offset = 0; offset <= (monthly ? 1 : 7); offset += 1) {
    const year = now.getFullYear();
    const month = now.getMonth();
    const date = new Date(year, month, now.getDate() + offset, hour, minute);
    if (monthly) {
      const last = new Date(year, month + offset + 1, 0).getDate();
      date.setFullYear(year, month + offset, Math.min(last, dayOfMonth));
      date.setHours(hour, minute, 0, 0);
    }
    if (pastEnd(date, endDate)) return null;
    if (
      date > now &&
      (monthly || type === 'daily' || eligible?.includes(date.getDay()))
    )
      return date.getTime();
  }
  return null;
}

export async function calculateNextWakeTime(
  pattern: RecurrencePattern,
  afterDate?: Date,
  settings?: SnoozrSettings,
  anchor?: number
) {
  return nextOccurrence(
    pattern,
    afterDate || new Date(),
    settings || (await getSnoozrSettings()),
    anchor
  );
}
