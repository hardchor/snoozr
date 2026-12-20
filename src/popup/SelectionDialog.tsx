import React from 'react';
import { Clock3 } from 'lucide-react';

import Dialog from '../components/Dialog';
import { NEXT_STARTUP } from '../types';
import { displayTime } from '../utils/clock';
import { calendarDay, shortDate } from '../utils/display';
import { SnoozrSettings } from '../utils/settings';
import { isSnoozableUrl } from '../utils/snoozes';
import { useMinute } from '../utils/useSchedule';
import { planWake, SnoozePlan } from './draft';

interface Props {
  scope: 'group' | 'window' | 'selected' | 'tab';
  settings: SnoozrSettings;
  tabs: chrome.tabs.Tab[];
  currentId: number;
  currentTitle: string;
  edited: boolean;
  plan: SnoozePlan;
  onDismiss: () => void;
  onSave: (pages: chrome.tabs.Tab[]) => void;
}

function canSave(tab: chrome.tabs.Tab) {
  return tab.id !== undefined && isSnoozableUrl(tab.url);
}

export default function SelectionDialog({
  scope,
  settings,
  tabs,
  currentId,
  currentTitle,
  edited,
  plan,
  onDismiss,
  onSave,
}: Props) {
  const now = useMinute();
  const wake = planWake(plan, now, settings);
  const day = wake && calendarDay(new Date(wake), now);
  const when =
    wake &&
    (wake === NEXT_STARTUP
      ? 'Next startup'
      : `${day === 'Today' || day === 'Tomorrow' ? day : shortDate(new Date(wake), now)}, ${displayTime(new Date(wake), settings.clock)}`);
  const current = tabs.filter((t) => t.id === currentId);
  const supported = tabs.every(canSave);
  if (scope === 'window' || scope === 'group') {
    const windowScope = scope === 'window';
    return (
      <Dialog
        title={windowScope ? 'Snooze this window?' : 'Snooze this group?'}
        onDismiss={onDismiss}
      >
        {wake && (
          <p className='next-wake'>
            {tabs.length} {tabs.length === 1 ? 'tab' : 'tabs'} ·{' '}
            {plan.recurrencePattern ? 'First return ' : ''}
            {when}
          </p>
        )}
        {(!supported || !wake) && (
          <p role='alert' className='form-error'>
            {!wake
              ? 'Choose a time in the future.'
              : 'Some tabs cannot be snoozed.'}
          </p>
        )}
        {supported && wake && windowScope && (
          <p className='muted mt-2'>This window will close.</p>
        )}
        {supported && wake && !windowScope && (
          <ul className='my-3 max-h-40 overflow-auto'>
            {tabs.map((t) => (
              <li className='truncate py-1' key={t.id}>
                {t.id === currentId && !plan.repeatLast
                  ? currentTitle
                  : t.title || t.url}
              </li>
            ))}
          </ul>
        )}
        <div className='modal-action'>
          <button type='button' className='btn btn-ghost' onClick={onDismiss}>
            Cancel
          </button>
          <button
            type='button'
            className='btn btn-primary'
            disabled={!wake || !supported}
            onClick={() => onSave(tabs)}
          >
            {windowScope ? 'Snooze window' : 'Snooze group'}
          </button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title={`${tabs.length} tabs selected`} onDismiss={onDismiss}>
      {wake ? (
        <p className='next-wake'>
          <Clock3 size={15} />
          {plan.recurrencePattern ? 'First return' : 'Reopen'} {when}
        </p>
      ) : (
        <p className='form-error' role='alert'>
          Choose a time in the future.
        </p>
      )}
      <ul className='my-3 max-h-40 overflow-auto'>
        {tabs.map((tab) => (
          <li
            key={tab.id ?? tab.url}
            className='flex items-center gap-2 py-1'
            title={tab.url}
          >
            <span className='truncate'>
              {tab.id === currentId && !plan.repeatLast
                ? currentTitle
                : tab.title || tab.url}
            </span>
            {tab.id === currentId && (
              <span className='count shrink-0'>This tab</span>
            )}
            {!canSave(tab) && (
              <span className='form-error shrink-0'>Unavailable</span>
            )}
          </li>
        ))}
      </ul>
      {edited && !plan.repeatLast && (
        <p className='hint'>Your edits apply only to this tab.</p>
      )}
      {!supported && (
        <p className='form-error' role='alert'>
          Some selected pages cannot be snoozed.
        </p>
      )}
      <div className='modal-action'>
        <button
          type='button'
          className='btn btn-ghost'
          disabled={!wake || !current.every(canSave)}
          onClick={() => onSave(current)}
        >
          This tab only
        </button>
        <button
          type='button'
          className='btn btn-primary'
          disabled={!wake || !supported}
          onClick={() => onSave(tabs)}
        >
          Snooze {tabs.length} tabs
        </button>
      </div>
    </Dialog>
  );
}
