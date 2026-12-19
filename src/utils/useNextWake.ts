import { useEffect, useState } from 'react';

import { RecurrencePattern } from '../types';
import { calculateNextWakeTime } from './recurrence';
import { SnoozrSettings } from './settings';
import { useMinute } from './useSchedule';

export function useNextWake(
  pattern: RecurrencePattern,
  settings: SnoozrSettings
) {
  const now = useMinute();
  const [preview, setPreview] = useState<{
    pattern: RecurrencePattern;
    wake: number | null;
  }>();
  useEffect(() => {
    let current = true;
    calculateNextWakeTime(pattern, new Date(now), settings).then((wake) => {
      if (current) setPreview({ pattern, wake });
    });
    return () => {
      current = false;
    };
  }, [now, pattern, settings]);
  if (pattern.type === 'weekly' && !pattern.daysOfWeek?.length)
    return { error: 'Select at least one day.' };
  if (preview?.pattern !== pattern) return {};
  const next = preview.wake;
  if (!next || (pattern.endDate && next > pattern.endDate))
    return { error: 'Choose an end date on or after the first wake time.' };
  return { next };
}
