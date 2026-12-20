import { displayTime } from './clock';
import { isSameDate } from './datetime';
import {
  buildPresetTitle,
  calculatePresetWakeTime,
  DEFAULT_SNOOZE_PRESETS,
  SnoozePreset,
} from './presets';
import { SnoozrSettings } from './settings';

export const dayNames = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function siteName(url?: string) {
  if (!url) return '';
  try {
    const site = new URL(url);
    return site.hostname.replace(/^www\./, '') || site.protocol;
  } catch {
    return url;
  }
}

export function calendarDay(date: Date, now: number) {
  const today = new Date(now);
  if (isSameDate(today, date)) return 'Today';
  today.setDate(today.getDate() + 1);
  if (isSameDate(today, date)) return 'Tomorrow';
  return dayNames[date.getDay()];
}

export function shortDate(date: Date, now: number) {
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year:
      date.getFullYear() === new Date(now).getFullYear()
        ? undefined
        : 'numeric',
  });
}

export function defaultPresetName(preset: SnoozePreset) {
  return DEFAULT_SNOOZE_PRESETS.find(
    (p) => p.kind === preset.kind && p.rule === preset.rule
  )?.titleTemplate;
}

export function presetDisplay(
  preset: SnoozePreset,
  settings: SnoozrSettings,
  now: number
) {
  const wake = new Date(calculatePresetWakeTime(preset, settings, now));
  const today = isSameDate(wake, new Date(now));
  const original = preset.titleTemplate === defaultPresetName(preset);
  let title = buildPresetTitle(preset, settings, now);
  if (original) {
    if (preset.kind === 'relative') {
      const { hours = 0, days = 0 } = preset.relative ?? {};
      title = days
        ? `In ${days}d${hours ? ` ${hours}h` : ''}`
        : `In ${hours}${hours === 1 ? ' hour' : ' hours'}`;
    } else if (preset.rule === 'tonight')
      title = today ? 'Tonight' : 'Tomorrow evening';
    else if (preset.rule === 'tomorrow_night') title = 'Tomorrow night';
    else if (preset.rule === 'tomorrow') title = 'Tomorrow';
    else if (preset.rule === 'weekend')
      title = title.startsWith('Next Weekend')
        ? 'Next weekend'
        : 'This weekend';
    else title = 'Next week';
  }
  const time = displayTime(wake, settings.clock);
  const day = wake.toLocaleDateString(undefined, { weekday: 'short' });
  const showDate = wake.getTime() - now > 7 * 86400000;
  const when = today
    ? time
    : `${showDate ? shortDate(wake, now) : day}, ${time}`;
  return { title, when, wake };
}
