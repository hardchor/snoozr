import type { RepeatChoice } from '../types';

export async function getLastSnooze(): Promise<RepeatChoice | undefined> {
  const { lastSnooze } = await chrome.storage.local
    .get('lastSnooze')
    .catch(() => ({ lastSnooze: undefined }));
  if (!lastSnooze || lastSnooze.isRecurring || lastSnooze.recurrencePattern)
    return undefined;
  const { delayMs, wakeTime } = lastSnooze;
  if (Number.isSafeInteger(delayMs) && wakeTime === undefined)
    return { delayMs };
  if (Number.isSafeInteger(wakeTime) && delayMs === undefined)
    return { wakeTime };
  return undefined;
}

export function repeatTime(last: RepeatChoice | undefined, now: number) {
  if (!last) return undefined;
  const wakeTime = 'delayMs' in last ? now + last.delayMs : last.wakeTime;
  return wakeTime > now && Number.isFinite(new Date(wakeTime).getTime())
    ? wakeTime
    : undefined;
}
