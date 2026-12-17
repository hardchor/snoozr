import { RecurrencePattern } from '../types';
import { nextOccurrence } from './recurrence';
import { SnoozrSettings } from './settings';
import { useMinute } from './useSchedule';

export default function useNextWake(
  pattern: RecurrencePattern,
  settings: SnoozrSettings
) {
  const now = useMinute();
  if (pattern.type === 'weekly' && !pattern.daysOfWeek?.length)
    return { error: 'Select at least one day.' };
  const next = nextOccurrence(pattern, new Date(now), settings);
  return next === null
    ? { error: 'Choose an end date that includes at least one wake-up.' }
    : { next };
}
