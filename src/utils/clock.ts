import { createContext } from 'react';
import type { SnoozrSettings } from './settings';

export type Clock = SnoozrSettings['clock'];
export const ClockContext = createContext<Clock>('auto');
export function twelveHour(clock: Clock, locale?: string) {
  if (clock === '12' || clock === '24') return clock === '12';
  return !!new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
  }).resolvedOptions().hour12;
}
export function displayTime(date: Date, clock?: Clock) {
  const twelve = twelveHour(clock);
  return date.toLocaleTimeString(undefined, {
    hour: twelve ? 'numeric' : '2-digit',
    minute: '2-digit',
    hourCycle: twelve ? 'h12' : 'h23',
  });
}
export function displayHM(time: string, clock?: Clock) {
  const [hour, minute] = time.split(':').map(Number);
  return displayTime(new Date(2000, 0, 1, hour, minute), clock);
}
