import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import {
  formatDateInputYMD,
  isSameDate,
  orderedWeekdayIndices,
  parseLocalTime,
} from '../utils/datetime';
import { dayNames } from '../utils/display';
import { useMinute } from '../utils/useSchedule';
import TimeField from './TimeField';

interface DateProps {
  value: string;
  onChange: (value: string) => void;
  startOfWeek: number;
}

export default function OneTimeSnoozeFields({
  value,
  onChange,
  startOfWeek,
}: DateProps) {
  const [day, time] = value.split('T');
  const selected = day ? new Date(`${day}T12:00`) : null;
  const [month, setMonth] = useState(() => {
    const start = selected ?? new Date();
    return new Date(start.getFullYear(), start.getMonth(), 1);
  });
  const now = useMinute();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const first = (month.getDay() - startOfWeek + 7) % 7;
  function inMonth(offset: number, date = 1) {
    return new Date(month.getFullYear(), month.getMonth() + offset, date);
  }
  function browse(offset: number) {
    setMonth(inMonth(offset));
    // Keep the time, but require an explicit date in the visible month.
    onChange(`T${time}`);
  }
  function adjustTime(minutes: number) {
    // Adjust the wall clock, then validate the selected local time in the form.
    const adjusted = new Date(`${value}:00Z`);
    adjusted.setUTCMinutes(adjusted.getUTCMinutes() + minutes);
    const next = adjusted.toISOString().slice(0, 16);
    onChange(next);
    setMonth(new Date(adjusted.getUTCFullYear(), adjusted.getUTCMonth(), 1));
  }
  const firstAvailable = month < today ? today : month;
  const anchor =
    selected && selected >= today && selected.getMonth() === month.getMonth()
      ? selected
      : firstAvailable;
  const slots = Math.ceil((first + inMonth(1, 0).getDate()) / 7) * 7;
  return (
    <>
      <div className='calendar'>
        <div className='flex items-center justify-between'>
          <h3 aria-live='polite' className='font-semibold'>
            {month.toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </h3>
          <div className='flex'>
            <button
              type='button'
              className='icon-btn'
              aria-label='Previous month'
              disabled={month <= today}
              onClick={() => browse(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              type='button'
              className='icon-btn'
              aria-label='Next month'
              onClick={() => browse(1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className='week-grid calendar-grid' key={month.getTime()}>
          {orderedWeekdayIndices(startOfWeek).map((d) => (
            <span key={d}>{dayNames[d].slice(0, 2)}</span>
          ))}
          {Array.from({ length: slots }, (_, i) => {
            const date = inMonth(0, i - first + 1);
            return (
              <button
                type='button'
                className='day'
                key={date.getTime()}
                disabled={date < today}
                tabIndex={isSameDate(anchor, date) ? 0 : -1}
                onKeyDown={(e) => {
                  const delta: Record<string, number> = {
                    ArrowLeft: -1,
                    ArrowRight: 1,
                    ArrowUp: -7,
                    ArrowDown: 7,
                  };
                  if (!(e.key in delta)) return;
                  e.preventDefault();
                  const target = new Date(date);
                  target.setDate(target.getDate() + delta[e.key]);
                  if (target < today) return;
                  onChange(`${formatDateInputYMD(target)}T${time}`);
                  setMonth(
                    new Date(target.getFullYear(), target.getMonth(), 1)
                  );
                  const grid = e.currentTarget.closest('.calendar');
                  window.requestAnimationFrame(() =>
                    grid
                      ?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
                      ?.focus()
                  );
                }}
                aria-label={date.toLocaleDateString('en-US', {
                  dateStyle: 'full',
                })}
                aria-current={isSameDate(today, date) ? 'date' : undefined}
                aria-pressed={selected ? isSameDate(selected, date) : false}
                data-outside={date.getMonth() !== month.getMonth()}
                onClick={() => {
                  onChange(`${formatDateInputYMD(date)}T${time}`);
                  setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                }}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>
      </div>
      <div className='wake-time'>
        <TimeField
          label='Wake time'
          value={time}
          onChange={(next) => onChange(`${day}T${next}`)}
        />
        {day ? (
          <div className='nudge'>
            <button
              type='button'
              aria-label='Subtract 15 minutes'
              disabled={parseLocalTime(value) - 15 * 60000 < today.getTime()}
              onClick={() => adjustTime(-15)}
            >
              −15 min
            </button>
            <button
              type='button'
              aria-label='Add 15 minutes'
              onClick={() => adjustTime(15)}
            >
              +15 min
            </button>
          </div>
        ) : (
          <span>Choose a day</span>
        )}
      </div>
    </>
  );
}
