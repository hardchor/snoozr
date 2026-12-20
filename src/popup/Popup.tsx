import React, { useCallback, useMemo, useState } from 'react';
import {
  AppWindow,
  ArrowUpRight,
  Copy,
  Layers,
  PanelsTopLeft,
  Pencil,
  Settings2,
  StickyNote,
} from 'lucide-react';

import { Brand, ThemeButton } from '../components/Brand';
import EditTabMetaModal from '../components/EditTabMetaModal';
import Favicon from '../components/Favicon';
import Undo from '../components/Undo';
import { NEXT_STARTUP, SnoozeCommand, SnoozeSource } from '../types';
import { ClockContext, displayTime } from '../utils/clock';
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
    selected: highlighted,
    windowTabs,
    groupTabs,
    returned,
    loading: tabLoading,
    details,
    setDetails,
  } = usePopupDraft();
  const [choice, setChoice] = useState<
    'tab' | 'selected' | 'group' | 'window'
  >();
  const scope = choice ?? ((highlighted?.length ?? 0) > 1 ? 'selected' : 'tab');
  const selected = {
    window: windowTabs,
    group: groupTabs,
    selected: highlighted,
    tab: undefined,
  }[scope];
  const unavailable = {
    selected: 'Select several tabs in Chrome first.',
    tab: '',
    group: 'This tab isn’t in a group.',
    window: 'Window unavailable.',
  };
  const [settings, , settingsLoading] = useSettings();
  const [presets, , presetsLoading] = useSnoozePresets();
  const { tabs } = useSchedule();
  const attention = tabs?.filter((t) => t.wakeStatus).length;
  const soonestWake = tabs?.reduce<number>(
    (soonest, t) =>
      t.wakeTime === NEXT_STARTUP ? soonest : Math.min(soonest, t.wakeTime),
    Infinity
  );
  let summary = '';
  if (attention)
    summary =
      attention === 1 ? '1 needs attention' : `${attention} need attention`;
  else if (soonestWake && Number.isFinite(soonestWake)) {
    const date = new Date(soonestWake);
    summary = `Next ${shortDate(date, Date.now())}, ${displayTime(date, settings.clock)}`;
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
        if (
          command.type === 'batch' &&
          command.collection &&
          selected?.some((t) => t.groupId >= 0)
        ) {
          const granted = await chrome.permissions.request({
            permissions: ['tabGroups'],
          });
          if (!granted)
            throw new Error('Allow tab groups to keep their names and colors.');
        }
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
    [busy, tab, selected]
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
      if (!confirmed && selected) {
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
      const collection =
        scope === 'window' || scope === 'group'
          ? {
              windowId: tab.windowId,
              ...(scope === 'group' && { groupId: tab.groupId }),
            }
          : undefined;
      submit(
        collection || entries.length > 1
          ? { type: 'batch', entries, delayMs, collection }
          : { type: 'create', ...entries[0], delayMs }
      );
    },
    [busy, details, submit, selected, tab, settings, scope]
  );
  const context = useMemo(() => {
    const source = tab?.id;
    const postpone =
      scope !== 'window' &&
      scope !== 'group' &&
      source !== undefined &&
      returned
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
    scope,
    tab,
  ]);
  const title =
    details.title.trim() || tab?.title || tab?.url || 'Untitled tab';
  const loading = tabLoading || settingsLoading || presetsLoading;
  return (
    <ClockContext.Provider value={settings.clock}>
      <main className='popup-shell'>
        <header className='popup-heading'>
          <Brand />
          <Undo tabs={tabs} disabled={busy} />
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
            <fieldset className='scope-picker' disabled={busy}>
              <legend className='sr-only'>Snooze</legend>
              {(
                [
                  ['tab', 'This tab', AppWindow, true],
                  [
                    'selected',
                    'Selected',
                    Copy,
                    (highlighted?.length ?? 0) > 1,
                  ],
                  ['group', 'Group', Layers, !!groupTabs?.length],
                  ['window', 'Window', PanelsTopLeft, !!windowTabs?.length],
                ] as const
              ).map(([value, label, Icon, available]) => (
                <label
                  key={value}
                  title={available ? label : unavailable[value]}
                >
                  <input
                    type='radio'
                    className='sr-only'
                    name='scope'
                    value={value}
                    disabled={!available}
                    checked={value === scope}
                    onChange={() => setChoice(value)}
                  />
                  <Icon size={17} />
                  {label}
                  {value === 'selected' && available
                    ? ` · ${highlighted?.length}`
                    : ''}
                </label>
              ))}
            </fieldset>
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
              {selected && (
                <span className='count'>
                  {scope === 'selected'
                    ? `${selected.length} selected`
                    : selected.length +
                      (selected.length === 1 ? ' tab' : ' tabs')}
                </span>
              )}
              <Pencil size={15} className='muted' />
            </button>
            {pending && selected && (
              <SelectionDialog
                scope={scope}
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
    </ClockContext.Provider>
  );
}
