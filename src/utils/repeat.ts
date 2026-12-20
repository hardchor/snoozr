import type { RepeatChoice } from '../types';
import type { SnoozrSettings } from './settings';

import { nextOccurrence } from './recurrence';
import { validPattern } from './snoozes';

export async function getLastSnooze(): Promise<RepeatChoice | undefined> {
  const { lastSnooze } = await chrome.storage.local
    .get('lastSnooze')
    .catch(() => ({ lastSnooze: undefined }));
  if (!lastSnooze || lastSnooze.isRecurring) return undefined;
  const { delayMs, wakeTime, recurrencePattern } = lastSnooze;
  if (recurrencePattern)
    return wakeTime === undefined &&
      delayMs === undefined &&
      validPattern(recurrencePattern, true)
      ? { recurrencePattern }
      : undefined;
  if (Number.isSafeInteger(delayMs) && wakeTime === undefined)
    return { delayMs };
  if (Number.isSafeInteger(wakeTime) && delayMs === undefined)
    return { wakeTime };
  return undefined;
}

export function repeatTime(
  last: RepeatChoice | undefined,
  now: number,
  settings: SnoozrSettings
) {
  if (!last) return undefined;
  if ('recurrencePattern' in last)
    return (
      nextOccurrence(last.recurrencePattern, new Date(now), settings) ??
      undefined
    );
  const wakeTime = 'delayMs' in last ? now + last.delayMs : last.wakeTime;
  return wakeTime > now && Number.isFinite(new Date(wakeTime).getTime())
    ? wakeTime
    : undefined;
}
