import { useEffect, useRef, useState } from 'react';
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
import { siteName } from '../utils/display';
import { getCurrentTab } from '../utils/tabs';
import { useSchedule } from '../utils/useSchedule';
import useSettings from '../utils/useSettings';
import useSnoozePresets from '../utils/useSnoozePresets';
import { PopupContext } from './context';
import Router from './router';
import { saveSnooze } from './save';

export default function Popup() {
  const [tab, setTab] = useState<chrome.tabs.Tab | null>();
  const [settings, , settingsLoading] = useSettings();
  const [presets, , presetsLoading] = useSnoozePresets();
  const { tabs } = useSchedule();
  const [details, setDetails] = useState({ title: '', note: '' });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A context menu launch provides a one-use tab ID. Read it once per popup.
  const source = useRef<ReturnType<typeof getCurrentTab> | null>(null);
  useEffect(() => {
    source.current ??= getCurrentTab();
    source.current.then(setTab);
  }, []);

  async function snooze(
    wakeTime: number,
    recurrencePattern?: RecurrencePattern
  ) {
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
      await saveSnooze({
        id: tab.id,
        url: tab.url,
        favicon: tab.favIconUrl,
        title: details.title.trim() || tab.title,
        note: details.note.trim() || undefined,
        createdAt: Date.now(),
        wakeTime,
        ...(recurrencePattern && { isRecurring: true, recurrencePattern }),
      });
    } catch {
      setError('Could not save this snooze. Check your snoozed tabs.');
      setBusy(false);
      return;
    }
    try {
      await chrome.tabs.remove(tab.id);
      window.close();
    } catch {
      setError('Snooze saved. Close the original tab manually.');
    }
  }

  const title =
    details.title.trim() || tab?.title || tab?.url || 'Untitled tab';
  const loading = tab === undefined || settingsLoading || presetsLoading;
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
      {loading ? (
        <div className='loading-view' role='status' aria-label='Loading'>
          <span className='loading loading-spinner' />
        </div>
      ) : !tab?.url || tab.id === undefined ? (
        <p className='p-5' role='alert'>
          Open a page, then try Snoozr again.
        </p>
      ) : (
        <>
          <button
            type='button'
            className='current-page'
            onClick={() => setEditing(true)}
            title={title + ' · Edit title and note'}
            aria-label={'Edit title and note: ' + title}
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
          <PopupContext.Provider
            value={{ settings, presets, busy: busy || editing, snooze }}
          >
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
        <ArrowUpRight size={16} className='ml-auto' />
      </a>
    </main>
  );
}
