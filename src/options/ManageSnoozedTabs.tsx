import React, { useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Search, SearchX, X } from 'lucide-react';

import { Confirm } from '../components/Dialog';
import Undo from '../components/Undo';
import { NEXT_STARTUP, SnoozedTab } from '../types';
import { formatDateInputYMD } from '../utils/datetime';
import { calendarDay, shortDate } from '../utils/display';
import { SnoozrSettings } from '../utils/settings';
import changeSnooze from '../utils/snoozes';
import { useMinute } from '../utils/useSchedule';
import AgendaRow from './AgendaRow';
import EditSnooze from './EditSnooze';
import EmptySchedule from './EmptySchedule';
import TransferTabs from './TransferTabs';

const filters = ['All', 'One-time', 'Recurring'];

export default function ManageSnoozedTabs({
  tabs,
  settings,
}: {
  tabs: SnoozedTab[];
  settings: SnoozrSettings;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [edit, setEdit] = useState<SnoozedTab>();
  const [remove, setRemove] = useState<SnoozedTab>();
  const [status, setStatus] = useState<{ message: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const now = useMinute();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (
        e.key !== '/' ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.defaultPrevented ||
        !search.current ||
        document.querySelector('dialog[open]') ||
        document.activeElement?.matches(
          'input,textarea,select,[contenteditable]'
        )
      )
        return;
      e.preventDefault();
      search.current.focus();
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);
  const notify = (message: string, error = false) => {
    setStatus({ message, error });
  };
  const perform = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setStatus(undefined);
    try {
      await action();
    } catch (reason) {
      notify(
        reason instanceof Error && reason.message
          ? reason.message
          : 'Could not complete the action. Check the schedule and try again.',
        true
      );
    } finally {
      setBusy(false);
    }
  };
  const matches = tabs
    .filter((t) => {
      if (
        filter !== 'All' &&
        Boolean(t.isRecurring) !== (filter === 'Recurring')
      )
        return false;
      return [t.title, t.url, t.note]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    })
    .sort(
      (a, b) =>
        Number(Boolean(b.wakeStatus)) - Number(Boolean(a.wakeStatus)) ||
        a.wakeTime - b.wakeTime
    );
  const groups = new Map<string, SnoozedTab[]>();
  matches.forEach((tab) => {
    let key =
      tab.wakeTime === NEXT_STARTUP
        ? 'startup'
        : formatDateInputYMD(new Date(tab.wakeTime));
    if (tab.wakeStatus) key = 'attention';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tab);
  });
  return (
    <section className='agenda'>
      <div className='page-heading'>
        <h1>Snoozed tabs</h1>
        <Undo tabs={tabs} disabled={busy} />
        <TransferTabs count={tabs.length} notify={notify} />
      </div>
      {status && (
        <div
          role='status'
          className={`notice${status.error ? 'form-error' : ''}`}
        >
          {status.error ? <CircleAlert size={18} /> : <Check size={18} />}
          {status.message}
          <button
            type='button'
            className='icon-btn ml-auto'
            aria-label='Dismiss'
            onClick={() => setStatus(undefined)}
          >
            <X />
          </button>
        </div>
      )}
      {!tabs.length ? (
        <EmptySchedule />
      ) : (
        <>
          <div className='tools'>
            <label className='search-tabs'>
              <Search size={17} />
              <input
                type='search'
                ref={search}
                aria-keyshortcuts='/'
                aria-label='Search snoozed tabs'
                placeholder='Search tabs, sites or notes'
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {!query && <kbd aria-hidden='true'>/</kbd>}
            </label>
            <div
              className='filters'
              role='group'
              aria-label='Filter by schedule'
            >
              {filters.map((name) => (
                <button
                  type='button'
                  key={name}
                  aria-pressed={name === filter}
                  onClick={() => setFilter(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <span className='sr-only' aria-live='polite'>
            {matches.length} matching tabs
          </span>
          {!matches.length && (
            <div className='empty'>
              <SearchX size={32} className='muted' />
              <h2>No matching tabs</h2>
              <button
                type='button'
                className='btn'
                onClick={() => {
                  setFilter('All');
                  setQuery('');
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {Array.from(groups, ([key, items]) => {
            const date = new Date(items[0].wakeTime);
            return (
              <section className='day-group' key={key}>
                {key === 'startup' && <h2>Next startup</h2>}
                {key === 'attention' ? (
                  <h2 className='attention'>
                    <CircleAlert size={17} />
                    Needs attention <span>{items.length}</span>
                  </h2>
                ) : (
                  key !== 'startup' && (
                    <h2>
                      {calendarDay(date, now)}{' '}
                      <span>{shortDate(date, now)}</span>
                    </h2>
                  )
                )}
                <ul>
                  {items.map((tab) => (
                    <AgendaRow
                      key={tab.id}
                      tab={tab}
                      now={now}
                      busy={busy}
                      perform={perform}
                      setEdit={setEdit}
                      setRemove={setRemove}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
      {edit && (
        <EditSnooze
          settings={settings}
          tab={edit}
          onDismiss={() => setEdit(undefined)}
          onSave={async ({ id, title, note, wakeTime, recurrencePattern }) => {
            const current = tabs.find((t) => t.id === id);
            if (
              !current ||
              current.wakeStatus ||
              current.wakeTime !== edit.wakeTime ||
              current.note !== edit.note ||
              current.title !== edit.title ||
              current.isRecurring !== edit.isRecurring ||
              JSON.stringify(current.recurrencePattern) !==
                JSON.stringify(edit.recurrencePattern)
            )
              throw new Error('This snooze changed. Reopen it before editing.');
            await changeSnooze({
              type: 'edit',
              id,
              title,
              note,
              wakeTime,
              recurrencePattern,
            });
          }}
        />
      )}
      {remove && (
        <Confirm
          title={
            remove.isRecurring ? 'Stop recurring snooze?' : 'Remove snooze?'
          }
          action='Remove'
          onDismiss={() => setRemove(undefined)}
          onConfirm={() => {
            setRemove(undefined);
            perform(() => changeSnooze({ type: 'delete', id: remove.id }));
          }}
        >
          Snoozr won’t reopen “{remove.title || remove.url || 'Untitled tab'}”
          {remove.isRecurring ? ' or schedule any future repeats' : ''}.
        </Confirm>
      )}
    </section>
  );
}
