import { RecurrencePattern } from '../types';
import { hourlyError, nextOccurrence } from './recurrence';
import { SnoozrSettings } from './settings';
import { useMinute } from './useSchedule';

export default function useNextWake(
  pattern: RecurrencePattern,
  settings: SnoozrSettings,
  anchor?: number
) {
  const now = useMinute();
  if (pattern.type === 'hourly') {
    const error = hourlyError(pattern);
    if (error) return { error };
  }
  if (pattern.type === 'weekly' && !pattern.daysOfWeek?.length)
    return { error: 'Select at least one day.' };
  const next = nextOccurrence(pattern, new Date(now), settings, anchor);
  return next === null
    ? { error: 'Choose an end date that includes at least one wake-up.' }
    : { next };
}
