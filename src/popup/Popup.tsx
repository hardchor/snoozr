import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Layers,
  Pencil,
  Settings2,
  StickyNote,
} from 'lucide-react';

import { Brand, ThemeButton } from '../components/Brand';
import EditTabMetaModal from '../components/EditTabMetaModal';
import Favicon from '../components/Favicon';
import { RecurrencePattern } from '../types';
import { formatTimeInputHM } from '../utils/datetime';
import { shortDate, siteName } from '../utils/display';
import changeSnooze from '../utils/snoozes';
import { useSchedule } from '../utils/useSchedule';
import useSettings from '../utils/useSettings';
import useSnoozePresets from '../utils/useSnoozePresets';
import { PopupContext, usePopupDraft } from './draft';
import Router from './router';

export default function Popup() {
  const {
    activeTab: tab,
    loading: tabLoading,
    details,
    setDetails,
  } = usePopupDraft();
  const [settings, , settingsLoading] = useSettings();
  const [presets, , presetsLoading] = useSnoozePresets();
  const { tabs } = useSchedule();
  const attention = tabs?.filter((t) => t.wakeStatus).length;
  const soonestWake = tabs?.reduce<number>(
    (soonest, t) => Math.min(soonest, t.wakeTime),
    Infinity
  );
  let summary = '';
  if (attention)
    summary =
      attention === 1 ? '1 needs attention' : `${attention} need attention`;
  else if (soonestWake && Number.isFinite(soonestWake)) {
    const date = new Date(soonestWake);
    summary = `Next ${shortDate(date, Date.now())}, ${formatTimeInputHM(date)}`;
  }
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const snooze = useCallback(
    async (wakeTime: number, recurrencePattern?: RecurrencePattern) => {
      if (busy || tab?.id === undefined || !tab.url) return;
      if (!Number.isFinite(wakeTime) || wakeTime <= Date.now()) {
        setError('Choose a time in the future.');
        return;
      }
      setBusy(true);
      setError('');
      try {
        const current = await chrome.tabs.get(tab.id);
        if (current.url !== tab.url) {
          setError('The page changed. Open Snoozr again.');
          setBusy(false);
          return;
        }
        await changeSnooze({
          type: 'create',
          source: tab.id,
          tab: {
            url: tab.url,
            favicon: tab.favIconUrl,
            title: details.title.trim() || tab.title,
            note: details.note.trim().slice(0, 300) || undefined,
            createdAt: Date.now(),
            wakeTime,
            ...(recurrencePattern && { isRecurring: true, recurrencePattern }),
          },
        });
        window.close();
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : 'Could not save this snooze. Check your snoozed tabs.'
        );
        setBusy(false);
      }
    },
    [busy, details, tab]
  );
  const context = useMemo(
    () => ({ settings, presets, busy: busy || editing, snooze }),
    [settings, presets, busy, editing, snooze]
  );
  const title =
    details.title.trim() || tab?.title || tab?.url || 'Untitled tab';
  const loading = tabLoading || settingsLoading || presetsLoading;
  return (
    <main className='popup-shell'>
      <header className='popup-heading'>
        <Brand />
        <ThemeButton />
        <a
          href='options.html#settings'
          target='_blank'
          rel='noreferrer'
          className='icon-btn'
          title='Settings'
          aria-label='Settings'
        >
          <Settings2 />
        </a>
      </header>
      {loading && (
        <div className='loading-view' role='status' aria-label='Loading'>
          <span className='loading loading-spinner' />
        </div>
      )}
      {!loading && (!tab?.url || tab.id === undefined) && (
        <p className='p-5' role='alert'>
          Open a page, then try Snoozr again.
        </p>
      )}
      {!loading && tab?.url && tab.id !== undefined && (
        <>
          <button
            type='button'
            className='current-page'
            disabled={busy}
            onClick={() => setEditing(true)}
            title={`${title} · Edit title and note`}
            aria-label={`Edit title and note: ${title}`}
          >
            <Favicon src={tab.favIconUrl} />
            <span className='min-w-0 flex-1'>
              <span className='block truncate font-semibold'>{title}</span>
              <span className='hint flex items-center gap-1'>
                {details.note && <StickyNote size={12} />}
                <span className='truncate'>
                  {details.note || siteName(tab.url)}
                </span>
              </span>
            </span>
            <Pencil size={15} className='muted' />
          </button>
          {editing && (
            <EditTabMetaModal
              details={{ ...details, title }}
              onDismiss={() => setEditing(false)}
              onChange={(next) => {
                setDetails({
                  title: next.title.trim(),
                  note: next.note.trim(),
                });
                setEditing(false);
              }}
            />
          )}
          {error && (
            <p className='form-error mx-4 mt-2' role='alert'>
              {error}
            </p>
          )}
          <PopupContext.Provider value={context}>
            <Router />
          </PopupContext.Provider>
        </>
      )}
      <a
        className='manager-link'
        href='options.html'
        target='_blank'
        rel='noreferrer'
      >
        <Layers size={16} /> Snoozed tabs{' '}
        {tabs && <span className='count'>{tabs.length}</span>}
        <span className='next-summary' data-attention={Boolean(attention)}>
          {summary}
        </span>
        <ArrowUpRight size={16} />
      </a>
    </main>
  );
}
