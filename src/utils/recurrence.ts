import { RecurrencePattern } from '../types';
import { computeWeekdayIndices } from './datetime';
import { getSnoozrSettings, SnoozrSettings } from './settings';

// End dates have always been stored as the UTC encoding of a calendar
// date (YYYY-MM-DD), not as an instant at which alarms must stop.
export function nextOccurrence(
  pattern: RecurrencePattern,
  now: Date,
  settings: SnoozrSettings
): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(pattern.time)) return null;
  if (pattern.endDate !== undefined && !Number.isFinite(pattern.endDate))
    return null;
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
    if (
      endDate !== undefined &&
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) > endDate
    )
      return null;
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
  settings?: SnoozrSettings
) {
  return nextOccurrence(
    pattern,
    afterDate || new Date(),
    settings || (await getSnoozrSettings())
  );
}
