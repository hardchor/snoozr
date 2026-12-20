import {
  NEXT_STARTUP,
  RecurrencePattern,
  SnoozeCommand,
  SnoozedTab,
} from '../types';
import { hourlyError } from './recurrence';

export default async function changeSnooze(command: SnoozeCommand) {
  const result = await chrome.runtime.sendMessage({ snooze: command });
  if (!result?.ok)
    throw new Error(result?.error || 'Snoozr could not save this change.');
}

export function isSnoozableUrl(url?: string): url is string {
  if (
    typeof url !== 'string' ||
    !/^(https?|file|chrome|brave|vivaldi|edge):\/\//i.test(url)
  )
    return false;
  try {
    new URL(url).toString();
    return true;
  } catch {
    return false;
  }
}

export function validPattern(p: RecurrencePattern, recurring?: boolean) {
  if (p.type === 'hourly') return recurring === true && !hourlyError(p);
  if (
    !['daily', 'weekdays', 'weekly', 'monthly'].includes(p.type) ||
    typeof p.time !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)
  )
    return false;
  if (p.endDate !== undefined && !Number.isFinite(p.endDate)) return false;
  if (
    p.daysOfWeek !== undefined &&
    (!Array.isArray(p.daysOfWeek) ||
      !p.daysOfWeek.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  )
    return false;
  if (p.type === 'weekly' && !p.daysOfWeek?.length) return false;
  return (
    p.type !== 'monthly' ||
    (Number.isInteger(p.dayOfMonth) &&
      Number(p.dayOfMonth) > 0 &&
      Number(p.dayOfMonth) <= 31)
  );
}

export function validTab(tab: SnoozedTab) {
  if (
    !tab ||
    !Number.isSafeInteger(tab.id) ||
    !Number.isFinite(tab.createdAt) ||
    !Number.isFinite(tab.wakeTime) ||
    Number.isNaN(new Date(tab.wakeTime).getTime())
  )
    return false;
  // Older exports can contain blank pages. Keep new snoozes restricted.
  if (tab.url !== 'about:blank' && !isSnoozableUrl(tab.url)) return false;
  if (
    [tab.title, tab.note, tab.favicon].some(
      (value) => value !== undefined && typeof value !== 'string'
    )
  )
    return false;
  if (tab.isRecurring !== undefined && typeof tab.isRecurring !== 'boolean')
    return false;
  if (
    tab.wakeStatus !== undefined &&
    (!['failed', 'uncertain'].includes(tab.wakeStatus) || tab.isRecurring)
  )
    return false;
  if (tab.layout !== undefined) {
    const { layout } = tab;
    if (
      !layout ||
      typeof layout.batch !== 'string' ||
      !layout.batch ||
      typeof layout.window !== 'boolean' ||
      typeof layout.pinned !== 'boolean' ||
      !Number.isSafeInteger(layout.index) ||
      layout.index < 0
    )
      return false;
    const { group } = layout;
    if (
      group !== undefined &&
      (!group ||
        layout.pinned ||
        !Number.isSafeInteger(group.id) ||
        typeof group.collapsed !== 'boolean' ||
        (group.title !== undefined && typeof group.title !== 'string') ||
        ![
          'grey',
          'blue',
          'red',
          'yellow',
          'green',
          'pink',
          'purple',
          'cyan',
          'orange',
        ].includes(group.color))
    )
      return false;
  }
  if (
    tab.wakeTime === NEXT_STARTUP &&
    (tab.isRecurring || tab.recurrencePattern)
  )
    return false;
  return tab.recurrencePattern
    ? validPattern(tab.recurrencePattern, tab.isRecurring)
    : !tab.isRecurring;
}

export function parseBackup(value: unknown) {
  const entries = Array.isArray(value)
    ? value
    : (value as { snoozedTabs?: unknown })?.snoozedTabs;
  if (!Array.isArray(entries)) throw new Error('Unrecognized Snoozr backup.');
  const tabs: SnoozedTab[] = entries.filter(validTab);
  return { tabs, skipped: entries.length - tabs.length };
}
