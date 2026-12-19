import React from 'react';
import {
  ArrowUpRight,
  Pencil,
  Repeat2,
  RotateCcw,
  StickyNote,
  Sunrise,
  Trash2,
} from 'lucide-react';

import Favicon from '../components/Favicon';
import { SnoozedTab } from '../types';
import { calculateTimeLeft, formatTimeInputHM } from '../utils/datetime';
import { dayNames, shortDate, siteName } from '../utils/display';
import changeSnooze from '../utils/snoozes';

function frequency(tab: SnoozedTab) {
  const pattern = tab.recurrencePattern;
  if (pattern?.type === 'hourly')
    return pattern.intervalHours === 1
      ? 'Hourly'
      : `Every ${pattern.intervalHours} hours`;
  if (pattern?.type === 'weekly' && Array.isArray(pattern.daysOfWeek))
    return pattern.daysOfWeek.map((i) => dayNames[i]?.slice(0, 3)).join(', ');
  if (pattern?.type === 'monthly') return 'Monthly';
  if (pattern?.type === 'weekdays') return 'Weekdays';
  if (pattern?.type === 'daily') return 'Daily';
  return 'Recurring';
}

interface Props {
  tab: SnoozedTab;
  now: number;
  busy: boolean;
  setEdit: (tab: SnoozedTab) => void;
  setRemove: (tab: SnoozedTab) => void;
  perform: (action: () => Promise<void>) => Promise<void>;
}

export default function AgendaRow({
  tab,
  now,
  busy,
  setEdit,
  setRemove,
  perform,
}: Props) {
  const title = tab.title || tab.url || 'Untitled tab';
  const time = new Date(tab.wakeTime);
  const left = calculateTimeLeft(tab.wakeTime, now);
  const due = left === 'Now' ? 'Due now' : `in ${left}`;
  const retry = Boolean(tab.wakeStatus);
  let wakeLabel = tab.isRecurring
    ? 'Open now and advance to the next occurrence'
    : 'Open now and end this snooze';
  if (retry) wakeLabel = 'Try to open this page again';
  return (
    <li className='agenda-row'>
      {retry ? (
        <div className='when'>
          <time dateTime={time.toISOString()}>{formatTimeInputHM(time)}</time>
          <span className='hint'>{shortDate(time, now)}</span>
        </div>
      ) : (
        <button
          type='button'
          className='when'
          title='Change time'
          aria-label={`Reschedule ${title} at ${formatTimeInputHM(time)}`}
          disabled={busy}
          onClick={() => setEdit(tab)}
        >
          <time dateTime={time.toISOString()}>{formatTimeInputHM(time)}</time>
          <span className='hint'>{due}</span>
        </button>
      )}
      <Favicon src={tab.favicon} />
      <div className='page-info'>
        <button
          type='button'
          className='open-copy'
          disabled={busy || !tab.url}
          title={`Open a copy and keep this snooze: ${title}`}
          onClick={() =>
            perform(async () => {
              await chrome.tabs.create({ url: tab.url });
            })
          }
        >
          <span className='truncate'>{title}</span>
          <ArrowUpRight size={14} aria-hidden='true' />
          <span className='sr-only'> (open a copy)</span>
        </button>
        {retry ? (
          <div className='wake-issue'>
            <span className='wrap-anywhere'>{tab.url}</span>
            <p>
              {tab.wakeStatus === 'failed'
                ? 'Couldn’t open this page.'
                : 'This page may already be open. Check your open tabs before retrying.'}
            </p>
          </div>
        ) : (
          <div className='site-info'>
            <span className='truncate'>{siteName(tab.url)}</span>
            {tab.isRecurring && (
              <span className='repeat'>
                <Repeat2 size={14} />
                {frequency(tab)}
              </span>
            )}
          </div>
        )}
        {tab.note && (
          <div className='note' title={tab.note}>
            <StickyNote size={13} />
            <span className={retry ? 'wrap-anywhere' : 'truncate'}>
              {tab.note}
            </span>
          </div>
        )}
      </div>
      <div className='row-actions'>
        <button
          type='button'
          className='btn wake'
          disabled={busy || !tab.url}
          title={wakeLabel}
          aria-label={(retry ? 'Retry ' : 'Wake now: ') + title}
          onClick={() =>
            perform(() => changeSnooze({ type: 'wake', id: tab.id }))
          }
        >
          {retry ? (
            <>
              <RotateCcw size={15} /> Retry
            </>
          ) : (
            <>
              <Sunrise size={16} /> Wake now
            </>
          )}
        </button>
        {!retry && (
          <button
            type='button'
            className='icon-btn'
            disabled={busy}
            title='Edit snooze'
            aria-label={`Edit ${title}`}
            onClick={() => setEdit(tab)}
          >
            <Pencil />
          </button>
        )}
        <button
          type='button'
          className='icon-btn delete'
          disabled={busy}
          title='Remove snooze'
          aria-label={`Remove ${title}`}
          onClick={() => setRemove(tab)}
        >
          <Trash2 />
        </button>
      </div>
    </li>
  );
}
