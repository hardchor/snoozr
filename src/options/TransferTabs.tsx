import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

import Dialog, { Confirm } from '../components/Dialog';
import { SnoozedTab, SnoozedTabsExport } from '../types';
import { readTabs } from '../utils/useSchedule';

async function exportTabs() {
  const payload: SnoozedTabsExport = {
    exportedWithVersion: chrome.runtime.getManifest().version,
    exportedAt: Date.now(),
    snoozedTabs: await readTabs(),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download =
    'snoozr-snoozed-tabs-' +
    new Date().toISOString().replace(/[:.]/g, '-') +
    '.json';
  link.click();
  URL.revokeObjectURL(url);
}

function parseFile(text: string) {
  const payload = JSON.parse(text);
  const items = Array.isArray(payload) ? payload : payload?.snoozedTabs;
  if (!Array.isArray(items)) throw new Error('Invalid format');
  const tabs = items.filter(
    (t: SnoozedTab) =>
      Number.isSafeInteger(t?.id) &&
      Number.isFinite(t?.wakeTime) &&
      Number.isFinite(new Date(t.wakeTime).getTime()) &&
      [t.title, t.note, t.url, t.favicon].every(
        (value) => value == null || typeof value === 'string'
      )
  );
  if (!tabs.length) throw new Error('Empty export');
  return { tabs, skipped: items.length - tabs.length };
}

interface Props {
  notify: (message: string, error?: boolean) => void;
  count: number;
}

export default function TransferTabs({ notify, count }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseFile>>();
  const [confirm, setConfirm] = useState(false);
  function close() {
    setPending(undefined);
    setConfirm(false);
  }
  async function selectFile(file: File) {
    try {
      setPending(parseFile(await file.text()));
    } catch {
      notify('Choose a Snoozr JSON export with at least one valid tab.', true);
    }
  }
  async function apply(replace: boolean) {
    if (!pending) return;
    close();
    let saved = false;
    try {
      const latest = await readTabs();
      const keep = replace ? [] : latest;
      const used = new Set(keep.map((t) => t.id));
      const added = pending.tabs.map((tab) => {
        let id = tab.id;
        while (used.has(id))
          id = Date.now() + Math.floor(Math.random() * 10000);
        used.add(id);
        return { ...tab, id };
      });
      await chrome.storage.local.set({ snoozedTabs: [...keep, ...added] });
      saved = true;
      if (replace) {
        const alarms = await chrome.alarms.getAll();
        await Promise.all(
          alarms
            .filter((a) => a.name.startsWith('snoozed-tab-'))
            .map((a) => chrome.alarms.clear(a.name))
        );
      }
      await Promise.all(
        added.map((t) =>
          chrome.alarms.create('snoozed-tab-' + t.id, { when: t.wakeTime })
        )
      );
      notify(
        'Imported ' + added.length + (added.length === 1 ? ' tab.' : ' tabs.')
      );
    } catch {
      notify(
        saved
          ? 'Tabs imported, but some alarms could not be set. Check the schedule.'
          : 'Could not import tabs.',
        true
      );
    }
  }
  return (
    <div className='transfer-actions'>
      <input
        type='file'
        accept='application/json,.json'
        hidden
        ref={input}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void selectFile(file);
          e.target.value = '';
        }}
      />
      <button
        type='button'
        className='btn btn-ghost'
        onClick={() => input.current?.click()}
      >
        <Upload size={15} />
        Import
      </button>
      <button
        type='button'
        className='btn'
        onClick={() =>
          exportTabs().catch(() => notify('Could not export tabs.', true))
        }
      >
        <Download size={15} />
        Export
      </button>
      {pending && !confirm && (
        <Dialog
          title={
            'Import ' +
            pending.tabs.length +
            (pending.tabs.length === 1 ? ' tab?' : ' tabs?')
          }
          onDismiss={close}
        >
          <p className='muted'>
            {count
              ? 'Merge keeps your existing tabs. Replace removes them first.'
              : 'Add these tabs to your schedule.'}{' '}
            {pending.skipped > 0 &&
              'Invalid entries skipped: ' + pending.skipped + '.'}
          </p>
          <div className='modal-action'>
            <button
              type='button'
              className='btn btn-ghost mr-auto'
              onClick={close}
            >
              Cancel
            </button>
            {count > 0 && (
              <button
                type='button'
                className='btn'
                onClick={() => setConfirm(true)}
              >
                Replace
              </button>
            )}
            <button
              type='button'
              className='btn btn-primary'
              onClick={() => apply(false)}
            >
              {count ? 'Merge' : 'Import'}
            </button>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Confirm
          title='Replace your schedule?'
          action='Replace all'
          onDismiss={close}
          onConfirm={() => apply(true)}
        >
          This removes all current snoozes, including recurring tabs and notes.
        </Confirm>
      )}
    </div>
  );
}
