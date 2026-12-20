import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Clock, StickyNote, Trash2 } from 'lucide-react';

import { Confirm } from '../components/Dialog';
import { HISTORY_LIMIT, ReopenedTab } from '../types';
import { ClockContext, displayTime } from '../utils/clock';
import { shortDate, siteName } from '../utils/display';
import changeSnooze from '../utils/snoozes';
import SnoozeAgain from './SnoozeAgain';

export default function TabHistory({ startOfWeek }: { startOfWeek: number }) {
  const clock = React.useContext(ClockContext);
  const [enabled, setEnabled] = useState<boolean>();
  const [tabs, setTabs] = useState<ReopenedTab[]>([]);
  const [confirm, setConfirm] = useState<'clear' | 'disable'>();
  const [selectedId, setSelectedId] = useState<number>();
  const [saved, setSaved] = useState(false);
  const selected = tabs.find((tab) => tab.id === selectedId);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let revision = 0;
    async function read() {
      revision += 1;
      const current = revision;
      try {
        const data = await chrome.storage.local.get([
          'historyEnabled',
          'reopenedTabs',
        ]);
        if (revision !== current) return;
        const on = data.historyEnabled === true;
        setEnabled(on);
        setTabs(on ? data.reopenedTabs ?? [] : []);
        if (!on) setConfirm(undefined);
      } catch {
        if (revision !== current) return;
        setEnabled(undefined);
        setTabs([]);
        setError('Could not load history. Reload this page to try again.');
      }
    }
    function update(
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) {
      if (area === 'local' && (changes.reopenedTabs || changes.historyEnabled))
        read();
    }
    chrome.storage.onChanged.addListener(update);
    read();
    return () => {
      revision += 1;
      chrome.storage.onChanged.removeListener(update);
    };
  }, []);

  async function perform(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      await action();
    } catch {
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className='page-heading'>
        <h1>History</h1>
        {tabs.length > 0 && (
          <button
            type='button'
            className='btn'
            disabled={busy}
            aria-label='Clear history'
            onClick={() => setConfirm('clear')}
          >
            <Trash2 size={15} /> Clear history
          </button>
        )}
      </div>
      <div className='setting-item'>
        <div>
          <h2>Reopened tabs</h2>
          <p>
            Save the last {HISTORY_LIMIT} tabs Snoozr reopens and their notes in
            this browser profile only.
          </p>
        </div>
        <label className='background-toggle'>
          <input
            type='checkbox'
            className='toggle toggle-primary'
            checked={enabled ?? false}
            disabled={enabled === undefined || busy}
            onChange={() => {
              if (enabled && tabs.length) setConfirm('disable');
              else
                perform(
                  () => changeSnooze({ type: 'setHistory', enabled: !enabled }),
                  'Could not change history settings. Try again.'
                );
            }}
          />
          Save history
        </label>
      </div>
      {error && (
        <p role='alert' className='form-error'>
          {error}
        </p>
      )}
      {enabled && saved && (
        <p className='notice' role='status'>
          Snoozed again.{' '}
          <a className='link' href='#tabs'>
            View snoozed tabs
          </a>
        </p>
      )}
      {enabled && !tabs.length && (
        <p className='muted'>Tabs will appear here when Snoozr reopens them.</p>
      )}
      <ul>
        {tabs.map((tab) => {
          const title = tab.title || tab.url;
          const time = new Date(tab.openedAt);
          return (
            <li className='agenda-row history-row' key={tab.id}>
              <div className='when'>
                <time dateTime={time.toISOString()}>
                  {displayTime(time, clock)}
                </time>
                <span className='hint'>{shortDate(time, Date.now())}</span>
              </div>
              <div>
                <button
                  type='button'
                  className='open-copy'
                  disabled={busy}
                  title={`Open ${tab.url}`}
                  aria-label={`Open ${title}`}
                  onClick={() =>
                    perform(
                      () => chrome.tabs.create({ url: tab.url }),
                      'Could not open this page. Try again.'
                    )
                  }
                >
                  <span className='truncate'>{title}</span>
                  <ArrowUpRight size={14} aria-hidden='true' />
                </button>
                <div className='site-info'>
                  <span className='truncate'>{siteName(tab.url)}</span>
                </div>
                {tab.note && (
                  <div className='note'>
                    <StickyNote size={13} className='shrink-0' />
                    <span className='wrap-anywhere'>{tab.note}</span>
                  </div>
                )}
              </div>
              <div className='row-actions'>
                <button
                  type='button'
                  className='btn wake'
                  disabled={busy}
                  aria-label={`Snooze again: ${title}`}
                  onClick={() => {
                    setSaved(false);
                    setError('');
                    setSelectedId(tab.id);
                  }}
                >
                  <Clock size={15} /> Snooze again
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {selected && (
        <SnoozeAgain
          tab={selected}
          startOfWeek={startOfWeek}
          onDismiss={() => setSelectedId(undefined)}
          onSaved={() => {
            setSaved(true);
            setSelectedId(undefined);
          }}
        />
      )}
      {confirm && (
        <Confirm
          title={confirm === 'disable' ? 'Turn off history?' : 'Clear history?'}
          action={
            confirm === 'disable' ? 'Turn off and clear' : 'Clear history'
          }
          onDismiss={() => setConfirm(undefined)}
          onConfirm={() => {
            setConfirm(undefined);
            perform(
              () =>
                changeSnooze(
                  confirm === 'disable'
                    ? { type: 'setHistory', enabled: false }
                    : { type: 'clearHistory' }
                ),
              'Could not clear history. Try again.'
            );
          }}
        >
          Snoozr will delete all history in this profile. Your snoozed tabs
          won’t change.
        </Confirm>
      )}
    </section>
  );
}
