import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Repeat2 } from 'lucide-react';

import RecurrenceFields from '../../components/RecurrenceFields';
import { RecurrencePattern } from '../../types';
import useNextWake from '../../utils/useNextWake';
import { usePopup } from '../draft';

export default function RecurringSnoozeView() {
  const { settings, busy, snooze } = usePopup();
  const [pattern, setPattern] = useState<RecurrencePattern>({
    type: 'daily',
    time: settings.startOfDay,
  });
  const result = useNextWake(pattern, settings);
  return (
    <section className='schedule-view'>
      <div className='schedule-heading'>
        <Link to='/' className='icon-btn' aria-label='Back to snooze times'>
          <ArrowLeft />
        </Link>
        <h1>Recurring snooze</h1>
      </div>
      <form
        className='form-stack'
        onSubmit={(e) => {
          e.preventDefault();
          if (result.next)
            snooze({ wakeTime: result.next, recurrencePattern: pattern });
        }}
      >
        <RecurrenceFields
          pattern={pattern}
          onChange={setPattern}
          settings={settings}
          result={result}
        />
        <button
          className='btn btn-primary'
          type='submit'
          disabled={busy || !result.next}
        >
          <Repeat2 size={17} />
          Snooze tab
        </button>
      </form>
    </section>
  );
}
