import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import OneTimeSnoozeFields from '../../components/OneTimeSnoozeFields';
import { displayTime } from '../../utils/clock';
import { formatDateInputYMD, parseLocalTime } from '../../utils/datetime';
import { dayNames, shortDate } from '../../utils/display';
import { useMinute } from '../../utils/useSchedule';
import { usePopup } from '../draft';

export default function CustomSnoozeView() {
  const { settings, busy, snooze } = usePopup();
  const now = useMinute();
  const [value, setValue] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return `${formatDateInputYMD(date)}T${settings.startOfDay}`;
  });
  const wake = parseLocalTime(value);
  const date = new Date(wake);
  let caption = 'Choose a day';
  if (Number.isFinite(wake)) {
    caption =
      wake <= now
        ? 'Choose a future time'
        : `Snooze until ${dayNames[date.getDay()].slice(0, 3)}, ${shortDate(date, now)} at ${displayTime(date, settings.clock)}`;
  } else if (!value.startsWith('T')) caption = 'This time doesn’t exist here';

  return (
    <section className='schedule-view'>
      <div className='schedule-heading'>
        <Link to='/' className='icon-btn' aria-label='Back to snooze times'>
          <ArrowLeft />
        </Link>
        <h1>Pick a date</h1>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          snooze({ wakeTime: wake });
        }}
      >
        <OneTimeSnoozeFields
          value={value}
          onChange={setValue}
          startOfWeek={settings.calendarStart ?? settings.startOfWeek}
        />
        <button
          className='btn btn-primary w-full'
          type='submit'
          disabled={busy || !(wake > now)}
        >
          <span aria-live='polite'>{caption}</span>
        </button>
      </form>
    </section>
  );
}
