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
import { SnoozeCommand, SnoozeSource } from '../types';
import { formatTimeInputHM } from '../utils/datetime';
import { shortDate, siteName } from '../utils/display';
import changeSnooze, { isSnoozableUrl } from '../utils/snoozes';
import { useSchedule } from '../utils/useSchedule';
import useSettings from '../utils/useSettings';
import useSnoozePresets from '../utils/useSnoozePresets';
import { planWake, PopupContext, SnoozePlan, usePopupDraft } from './draft';
import Router from './router';
import SelectionDialog from './SelectionDialog';

export default function Popup() {
  const {
    activeTab: tab,
    selected,
    returned,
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
  const [pending, setPending] = useState<SnoozePlan>();

  const submit = useCallback(
    async (command: SnoozeCommand) => {
      if (busy || tab?.id === undefined || !tab.url) return;
      setPending(undefined);
      setBusy(true);
      setError('');
      try {
        const current = await chrome.tabs.get(tab.id);
        if (current.url !== tab.url) {
          setError('The page changed. Open Snoozr again.');
          setBusy(false);
          return;
        }
        await changeSnooze(command);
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
    [busy, tab]
  );
  const snooze = useCallback(
    (plan: SnoozePlan, confirmed?: chrome.tabs.Tab[]) => {
      if (busy || tab?.id === undefined || !tab.url) return;
      setError('');
      const createdAt = Date.now();
      const wakeTime = planWake(plan, createdAt, settings);
      if (!wakeTime) {
        setPending(undefined);
        setError('Choose a time in the future.');
        return;
      }
      if (!confirmed && selected && selected.length > 1) {
        setPending(plan);
        return;
      }
      const { recurrencePattern } = plan;
      const delayMs = 'delayMs' in plan ? plan.delayMs : undefined;
      const pages = confirmed ?? [tab];
      const entries: SnoozeSource[] = pages.flatMap((page) => {
        if (page.id === undefined || !isSnoozableUrl(page.url)) return [];
        const draft =
          !plan.repeatLast && page.id === tab.id ? details : undefined;
        return [
          {
            source: page.id,
            tab: {
              url: page.url,
              favicon: page.favIconUrl,
              title: draft?.title.trim() || page.title,
              note: draft?.note.trim().slice(0, 300) || undefined,
              createdAt,
              wakeTime,
              ...(recurrencePattern && {
                isRecurring: true,
                recurrencePattern,
              }),
            },
          },
        ];
      });
      if (entries.length !== pages.length) {
        setPending(undefined);
        setError('This page cannot be snoozed.');
        return;
      }
      submit(
        entries.length > 1
          ? { type: 'batch', entries, delayMs }
          : { type: 'create', ...entries[0], delayMs }
      );
    },
    [busy, details, submit, selected, tab, settings]
  );
  const context = useMemo(() => {
    const source = tab?.id;
    const postpone =
      source !== undefined && returned
        ? () => submit({ type: 'postpone', source, id: returned.id })
        : undefined;
    return {
      settings,
      presets,
      busy: busy || editing || !!pending,
      snooze,
      postpone,
      returned,
    };
  }, [
    settings,
    presets,
    busy,
    editing,
    pending,
    snooze,
    submit,
    returned,
    tab,
  ]);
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
            {selected && selected.length > 1 && (
              <span className='count'>{selected.length} selected</span>
            )}
            <Pencil size={15} className='muted' />
          </button>
          {pending && selected && (
            <SelectionDialog
              settings={settings}
              tabs={selected}
              currentId={tab.id}
              currentTitle={title}
              edited={Boolean(details.title || details.note)}
              plan={pending}
              onDismiss={() => setPending(undefined)}
              onSave={(pages) => snooze(pending, pages)}
            />
          )}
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
