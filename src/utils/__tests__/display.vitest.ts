import { describe, expect, it } from 'vitest';

import { calendarDay, presetDisplay } from '../display';
import { DEFAULT_SNOOZE_PRESETS } from '../presets';
import { DEFAULT_SETTINGS as defaults } from '../settings';

const DEFAULT_SETTINGS = { ...defaults, clock: '24' as const };
describe('wake labels', () => {
  const now = new Date(2026, 11, 14, 19).getTime();
  it('uses the actual wake day for the evening preset after hours', () => {
    expect(
      presetDisplay(DEFAULT_SNOOZE_PRESETS[1], DEFAULT_SETTINGS, now)
    ).toMatchObject({ title: 'Tomorrow evening', when: 'Tue, 18:00' });
  });
  it('follows schedule changes when an automatically named preset is edited', () => {
    const preset = {
      ...DEFAULT_SNOOZE_PRESETS[2],
      id: 'custom',
      relative: undefined,
      rule: 'tonight' as const,
      titleTemplate: DEFAULT_SNOOZE_PRESETS[1].titleTemplate,
    };
    expect(presetDisplay(preset, DEFAULT_SETTINGS, now).title).toBe(
      'Tomorrow evening'
    );
  });
  it('respects customized label templates and start of day', () => {
    const preset = {
      ...DEFAULT_SNOOZE_PRESETS[2],
      titleTemplate: 'Coffee at {startOfDay}',
    };
    expect(
      presetDisplay(preset, { ...DEFAULT_SETTINGS, startOfDay: '08:15' }, now)
    ).toMatchObject({ title: 'Coffee at 08:15', when: 'Tue, 08:15' });
  });
  it('groups the day after New Year’s Eve as tomorrow', () => {
    expect(
      calendarDay(
        new Date(2027, 0, 1, 18),
        new Date(2026, 11, 31, 23).getTime()
      )
    ).toBe('Tomorrow');
  });
});

it('uses tomorrow’s local end of day before and after tonight, across New Year', () => {
  const preset = DEFAULT_SNOOZE_PRESETS.find((p) => p.id === 'tomorrow_night')!;
  [8, 23].forEach((hour) => {
    expect(
      presetDisplay(
        preset,
        { ...DEFAULT_SETTINGS, endOfDay: '21:15' },
        new Date(2026, 11, 31, hour).getTime()
      )
    ).toMatchObject({
      title: 'Tomorrow night',
      wake: new Date(2027, 0, 1, 21, 15),
    });
  });
});
