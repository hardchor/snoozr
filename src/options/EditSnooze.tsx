import React, { useState } from 'react';

import Dialog from '../components/Dialog';
import { TabFields } from '../components/EditTabMetaModal';
import OneTimeSnoozeFields from '../components/OneTimeSnoozeFields';
import RecurrenceFields from '../components/RecurrenceFields';
import { NEXT_STARTUP, RecurrencePattern, SnoozedTab } from '../types';
import {
  formatDateInputYMD,
  formatTimeInputHM,
  parseLocalTime,
} from '../utils/datetime';
import { nextOccurrence } from '../utils/recurrence';
import { SnoozrSettings } from '../utils/settings';
import useNextWake from '../utils/useNextWake';
import { useMinute } from '../utils/useSchedule';

interface Props {
  tab: SnoozedTab;
  settings: SnoozrSettings;
  onDismiss: () => void;
  onSave: (tab: SnoozedTab) => Promise<void>;
}

export default function EditSnooze({
  tab,
  settings,
  onDismiss,
  onSave,
}: Props) {
  const [details, setDetails] = useState({
    title: tab.title ?? '',
    note: tab.note ?? '',
  });
  const [startup, setStartup] = useState(tab.wakeTime === NEXT_STARTUP);
  const wake = new Date(
    tab.wakeTime === NEXT_STARTUP ? Date.now() + 3600000 : tab.wakeTime
  );
  const original = `${formatDateInputYMD(wake)}T${formatTimeInputHM(wake)}`;
  const [dateTime, setDateTime] = useState(original);
  const [pattern, setPattern] = useState<RecurrencePattern>(
    tab.recurrencePattern ?? { type: 'daily', time: formatTimeInputHM(wake) }
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const now = useMinute();
  const prior = tab.recurrencePattern;
  const anchor =
    pattern.type === 'hourly' &&
    prior?.type === 'hourly' &&
    !prior.activeHours &&
    prior.intervalHours === pattern.intervalHours
      ? tab.wakeTime
      : undefined;
  const result = useNextWake(pattern, settings, anchor);
  const unchanged = tab.isRecurring
    ? pattern === tab.recurrencePattern
    : !startup && tab.wakeTime !== NEXT_STARTUP && dateTime === original;
  const updatedWake = tab.isRecurring ? result.next : parseLocalTime(dateTime);
  const timedWake = unchanged ? tab.wakeTime : updatedWake;
  const wakeTime = startup ? NEXT_STARTUP : timedWake;
  const valid = wakeTime !== undefined && wakeTime > now;
  async function save() {
    if (!valid || busy) return;
    const confirmed =
      !unchanged && pattern.type === 'hourly' && !pattern.activeHours
        ? nextOccurrence(pattern, new Date(), settings, anchor)
        : wakeTime;
    if (!confirmed) {
      setError('Choose an end date that includes at least one wake-up.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...tab,
        title: details.title.trim() || tab.title,
        note: details.note.trim() || undefined,
        wakeTime: confirmed,
        ...(tab.isRecurring && { recurrencePattern: pattern }),
      });
      onDismiss();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not update this snooze. Check the schedule and try again.'
      );
      setBusy(false);
    }
  }
  return (
    <Dialog title='Edit snooze' onDismiss={onDismiss}>
      <form
        className='form-stack'
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <TabFields details={details} onChange={setDetails} />
        {!tab.isRecurring && (
          <label className='flex items-center gap-2'>
            <input
              type='checkbox'
              className='checkbox'
              checked={startup}
              onChange={(e) => setStartup(e.target.checked)}
            />
            Next startup
          </label>
        )}
        {tab.isRecurring ? (
          <RecurrenceFields
            settings={settings}
            pattern={pattern}
            onChange={setPattern}
            result={unchanged ? { next: tab.wakeTime } : result}
          />
        ) : (
          !startup && (
            <OneTimeSnoozeFields
              value={dateTime}
              onChange={setDateTime}
              startOfWeek={settings.calendarStart ?? settings.startOfWeek}
            />
          )
        )}
        {((!valid && !result.error && !dateTime.startsWith('T')) || error) && (
          <p role='alert' className='form-error'>
            {error ||
              (Number.isNaN(wakeTime)
                ? 'This local time does not exist. Choose another time.'
                : 'Choose a future time.')}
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
            Save changes
          </button>
        </div>
      </form>
    </Dialog>
  );
}
