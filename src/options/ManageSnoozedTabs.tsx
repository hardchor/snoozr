import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CircleAlert,
  Pencil,
  Repeat2,
  Search,
  SearchX,
  StickyNote,
  Sunrise,
  Trash2,
  X,
} from 'lucide-react';

import { Confirm } from '../components/Dialog';
import Favicon from '../components/Favicon';
import { SnoozedTab } from '../types';
import {
  calculateTimeLeft,
  formatDateInputYMD,
  formatTimeInputHM,
} from '../utils/datetime';
import { calendarDay, dayNames, shortDate, siteName } from '../utils/display';
import { SnoozrSettings } from '../utils/settings';
import { useMinute } from '../utils/useSchedule';
import EditSnooze from './EditSnooze';
import EmptySchedule from './EmptySchedule';
import { changeTab, wakeNow } from './scheduleActions';
import TransferTabs from './TransferTabs';

const filters = ['All', 'One-time', 'Recurring'];

function frequency(tab: SnoozedTab) {
  const pattern = tab.recurrencePattern;
  if (pattern?.type === 'weekly' && Array.isArray(pattern.daysOfWeek))
    return pattern.daysOfWeek.map((i) => dayNames[i]?.slice(0, 3)).join(', ');
  if (pattern?.type === 'monthly') return 'Monthly';
  if (pattern?.type === 'weekdays') return 'Weekdays';
  if (pattern?.type === 'daily') return 'Daily';
  return 'Recurring';
}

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
  function notify(message: string, error = false) {
    setStatus({ message, error });
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setStatus(undefined);
    try {
      await action();
    } catch {
      notify(
        'Could not complete the action. Check the schedule and try again.',
        true
      );
    } finally {
      setBusy(false);
    }
  }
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
    .sort((a, b) => a.wakeTime - b.wakeTime);
  const groups = new Map<string, SnoozedTab[]>();
  for (const tab of matches) {
    const key = formatDateInputYMD(new Date(tab.wakeTime));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tab);
  }
  return (
    <section className='agenda'>
      <div className='page-heading'>
        <h1>Snoozed tabs</h1>
        <TransferTabs count={tabs.length} notify={notify} />
      </div>
      {status && (
        <div
          role='status'
          className={'notice' + (status.error ? ' form-error' : '')}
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
                aria-label='Search snoozed tabs'
                placeholder='Search tabs, sites or notes'
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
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
                <h2>
                  {calendarDay(date, now)} <span>{shortDate(date, now)}</span>
                </h2>
                <ul>
                  {items.map((tab) => {
                    const title = tab.title || tab.url || 'Untitled tab';
                    const time = new Date(tab.wakeTime);
                    const left = calculateTimeLeft(tab.wakeTime, now);
                    return (
                      <li className='agenda-row' key={tab.id}>
                        <div className='when'>
                          <time dateTime={time.toISOString()}>
                            {formatTimeInputHM(time)}
                          </time>
                          <span className='hint'>
                            {left === 'Now' ? 'Due now' : 'in ' + left}
                          </span>
                        </div>
                        <Favicon src={tab.favicon} />
                        <div className='page-info'>
                          <button
                            type='button'
                            className='open-copy'
                            disabled={!tab.url}
                            title={'Open a copy and keep this snooze: ' + title}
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
                          <div className='site-info'>
                            <span className='truncate'>
                              {siteName(tab.url)}
                            </span>
                            {tab.isRecurring && (
                              <span className='repeat'>
                                <Repeat2 size={14} />
                                {frequency(tab)}
                              </span>
                            )}
                          </div>
                          {tab.note && (
                            <div className='note' title={tab.note}>
                              <StickyNote size={13} />
                              <span className='truncate'>{tab.note}</span>
                            </div>
                          )}
                        </div>
                        <div className='row-actions'>
                          <button
                            type='button'
                            className='btn wake'
                            disabled={busy || !tab.url}
                            title={
                              tab.isRecurring
                                ? 'Open now and advance to the next occurrence'
                                : 'Open now and end this snooze'
                            }
                            onClick={() => perform(() => wakeNow(tab))}
                          >
                            <Sunrise size={16} />
                            Wake now
                          </button>
                          <button
                            type='button'
                            className='icon-btn'
                            disabled={busy}
                            title='Edit snooze'
                            aria-label={'Edit ' + title}
                            onClick={() => setEdit(tab)}
                          >
                            <Pencil />
                          </button>
                          <button
                            type='button'
                            className='icon-btn delete'
                            disabled={busy}
                            title='Remove snooze'
                            aria-label={'Remove ' + title}
                            onClick={() => setRemove(tab)}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </li>
                    );
                  })}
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
          onSave={(next) => changeTab(edit, next)}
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
            void perform(() => changeTab(remove));
          }}
        >
          Snoozr won’t reopen “{remove.title || remove.url || 'Untitled tab'}”
          {remove.isRecurring ? ' or schedule any future repeats' : ''}.
        </Confirm>
      )}
    </section>
  );
}
