import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import OneTimeSnoozeFields from '../../components/OneTimeSnoozeFields';
import { formatDateInputYMD } from '../../utils/datetime';
import { useMinute } from '../../utils/useSchedule';
import { usePopup } from '../context';

export default function CustomSnoozeView() {
  const { settings, busy, snooze } = usePopup();
  const now = useMinute();
  const [value, setValue] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return formatDateInputYMD(date) + 'T' + settings.startOfDay;
  });
  const wake = new Date(value).getTime();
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
          void snooze(wake);
        }}
      >
        <OneTimeSnoozeFields
          value={value}
          onChange={setValue}
          startOfWeek={settings.startOfWeek}
        />
        <button
          className='btn btn-primary w-full'
          type='submit'
          disabled={busy || !(wake > now)}
        >
          {Number.isFinite(wake) && wake <= now
            ? 'Choose a future time'
            : 'Snooze tab'}
        </button>
      </form>
    </section>
  );
}
