import React from 'react';
import { CalendarClock } from 'lucide-react';

import { RecurrencePattern } from '../types';
import { displayTime } from '../utils/clock';
import {
  computeWeekdayIndices,
  formatDateInputYMD,
  getAllDayIndices,
  orderedWeekdayIndices,
} from '../utils/datetime';
import { dayNames, shortDate } from '../utils/display';
import { SnoozrSettings } from '../utils/settings';
import TimeField from './TimeField';

interface Props {
  pattern: RecurrencePattern;
  onChange: (pattern: RecurrencePattern) => void;
  settings: SnoozrSettings;
  result: { next?: number; error?: string };
}

export default function RecurrenceFields({
  pattern,
  onChange,
  settings,
  result,
}: Props) {
  const weekdays = computeWeekdayIndices(
    settings.startOfWeek,
    settings.startOfWeekend
  );
  const hourly = pattern.type === 'hourly';
  const hours = hourly ? pattern.activeHours : undefined;
  const calendar = hourly ? undefined : pattern;
  let selected = calendar?.daysOfWeek ?? [new Date().getDay()];
  if (pattern.type === 'daily') selected = getAllDayIndices();
  if (pattern.type === 'weekdays') selected = weekdays;
  function changeType(type: RecurrencePattern['type']) {
    if (type === 'hourly') {
      onChange({ type, intervalHours: 1, endDate: pattern.endDate });
      return;
    }
    onChange({
      type,
      endDate: pattern.endDate,
      time: calendar?.time ?? settings.startOfDay,
      daysOfWeek:
        type === 'weekly'
          ? calendar?.daysOfWeek ?? [new Date().getDay()]
          : undefined,
      dayOfMonth:
        type === 'monthly'
          ? calendar?.dayOfMonth ?? new Date().getDate()
          : undefined,
    });
  }
  function toggle(day: number) {
    const daysOfWeek = selected.includes(day)
      ? selected.filter((d) => d !== day)
      : [...selected, day].sort();
    if (calendar) onChange({ ...calendar, type: 'weekly', daysOfWeek });
  }
  const next = result.next && new Date(result.next);
  return (
    <>
      <div className='grid grid-cols-2 gap-3'>
        <label className='field'>
          Repeat
          <select
            className='select'
            value={pattern.type}
            onChange={(e) =>
              changeType(e.target.value as RecurrencePattern['type'])
            }
          >
            <option value='hourly'>Hourly</option>
            <option value='daily'>Every day</option>
            <option value='weekdays'>Weekdays</option>
            <option value='weekly'>Weekly</option>
            <option value='monthly'>Monthly</option>
          </select>
        </label>
        {hourly ? (
          <label className='field'>
            Every
            <select
              className='select'
              value={pattern.intervalHours}
              onChange={(e) =>
                onChange({ ...pattern, intervalHours: Number(e.target.value) })
              }
            >
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i === 0 ? '1 hour' : `${i + 1} hours`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <TimeField
            label='Wake time'
            value={pattern.time}
            onChange={(time) => onChange({ ...pattern, time })}
          />
        )}
      </div>
      {hourly && (
        <div className='grid grid-cols-2 gap-3'>
          <label className='flex items-center gap-2 font-medium'>
            <input
              type='checkbox'
              className='toggle toggle-sm toggle-primary'
              checked={!!hours}
              onChange={(e) =>
                onChange({
                  ...pattern,
                  activeHours: e.target.checked
                    ? { start: settings.startOfDay, end: settings.endOfDay }
                    : undefined,
                })
              }
            />
            Active hours
          </label>
          <label className='flex items-center gap-2 font-medium'>
            <input
              type='checkbox'
              className='toggle toggle-sm toggle-primary'
              checked={!!pattern.weekdaysOnly}
              onChange={(e) =>
                onChange({ ...pattern, weekdaysOnly: e.target.checked })
              }
            />
            Weekdays only
          </label>
          {hours && (
            <>
              <TimeField
                label='From'
                value={hours.start}
                onChange={(start) =>
                  onChange({ ...pattern, activeHours: { ...hours, start } })
                }
              />
              <TimeField
                label='Through'
                value={hours.end}
                onChange={(end) =>
                  onChange({ ...pattern, activeHours: { ...hours, end } })
                }
              />
            </>
          )}
        </div>
      )}
      {pattern.type === 'monthly' ? (
        <label className='field'>
          Day of the month
          <select
            className='select'
            value={pattern.dayOfMonth ?? 1}
            onChange={(e) =>
              onChange({ ...pattern, dayOfMonth: Number(e.target.value) })
            }
          >
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i + 1}>{i + 1}</option>
            ))}
          </select>
        </label>
      ) : (
        !hourly && (
          <fieldset>
            <legend className='field-name'>Repeat on</legend>
            <div className='week-grid'>
              {orderedWeekdayIndices(
                settings.calendarStart ?? settings.startOfWeek
              ).map((d) => (
                <button
                  type='button'
                  className='choice'
                  key={d}
                  aria-label={dayNames[d]}
                  aria-pressed={selected.includes(d)}
                  onClick={() => toggle(d)}
                >
                  {dayNames[d].slice(0, 2)}
                </button>
              ))}
            </div>
          </fieldset>
        )
      )}
      <label className='field'>
        End date (optional)
        <input
          type='date'
          className='input'
          min={formatDateInputYMD(new Date())}
          value={
            pattern.endDate
              ? new Date(pattern.endDate).toISOString().slice(0, 10)
              : ''
          }
          onChange={(e) =>
            onChange({
              ...pattern,
              endDate: e.target.value
                ? new Date(e.target.value).getTime()
                : undefined,
            })
          }
        />
      </label>
      <div aria-live='polite'>
        {result.error && <p className='form-error'>{result.error}</p>}
        {next && (
          <p className='next-wake'>
            <CalendarClock size={16} />
            Next: {dayNames[next.getDay()].slice(0, 3)},{' '}
            {shortDate(next, Date.now())} at {displayTime(next, settings.clock)}
          </p>
        )}
      </div>
    </>
  );
}
