import React, { useState } from 'react';
import type { ReopenedTab } from '../types';

import Dialog from '../components/Dialog';
import OneTimeSnoozeFields from '../components/OneTimeSnoozeFields';
import { nextDayForDatetimeLocal, parseLocalTime } from '../utils/datetime';
import changeSnooze from '../utils/snoozes';
import { useMinute } from '../utils/useSchedule';

interface Props {
  tab: ReopenedTab;
  startOfWeek: number;
  onDismiss: () => void;
  onSaved: () => void;
}

export default function SnoozeAgain({
  tab,
  startOfWeek,
  onDismiss,
  onSaved,
}: Props) {
  const [dateTime, setDateTime] = useState(nextDayForDatetimeLocal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const now = useMinute();
  const wakeTime = parseLocalTime(dateTime);
  const valid = wakeTime > now;

  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await changeSnooze({ type: 'resnooze', id: tab.id, wakeTime });
      onSaved();
    } catch {
      setError(
        'Could not snooze this page. Check your snoozed tabs and try again.'
      );
      setBusy(false);
    }
  }

  return (
    <Dialog title='Snooze again' onDismiss={onDismiss}>
      <form
        className='form-stack'
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div>
          <p className='truncate font-semibold'>{tab.title || tab.url}</p>
          <p className='muted'>
            This one-time snooze won’t change any repeats.
          </p>
        </div>
        <OneTimeSnoozeFields
          value={dateTime}
          onChange={(next) => {
            setDateTime(next);
            setError('');
          }}
          startOfWeek={startOfWeek}
        />
        {((!valid && !dateTime.startsWith('T')) || error) && (
          <p role='alert' className='form-error'>
            {error || 'Choose a future time.'}
          </p>
        )}
        <div className='modal-action'>
          <button type='button' className='btn btn-ghost' onClick={onDismiss}>
            Cancel
          </button>
          <button
            type='submit'
            className='btn btn-primary'
            disabled={!valid || busy}
          >
            Snooze again
          </button>
        </div>
      </form>
    </Dialog>
  );
}
