import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

import Dialog, { Confirm } from '../components/Dialog';
import { SnoozedTabsExport } from '../types';
import changeSnooze, { parseBackup } from '../utils/snoozes';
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
  link.download = `snoozr-snoozed-tabs-${new Date()
    .toISOString()
    .replace(/[:.]/g, '-')}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

interface Props {
  notify: (message: string, error?: boolean) => void;
  count: number;
}

export default function TransferTabs({ notify, count }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseBackup>>();
  const [confirm, setConfirm] = useState(false);
  const close = () => {
    setPending(undefined);
    setConfirm(false);
  };
  async function selectFile(file: File) {
    try {
      const backup = parseBackup(JSON.parse(await file.text()));
      if (!backup.tabs.length) throw new Error('Empty backup');
      setPending(backup);
    } catch {
      notify('Choose a Snoozr JSON export with at least one valid tab.', true);
    }
  }
  async function apply(replace: boolean) {
    if (!pending) return;
    close();
    const { tabs, skipped } = pending;
    try {
      await changeSnooze({ type: replace ? 'replace' : 'merge', tabs });
      notify(
        `Imported ${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}.${skipped ? ` Skipped ${skipped} invalid entries.` : ''}`
      );
    } catch (reason) {
      notify(
        reason instanceof Error ? reason.message : 'Could not import tabs.',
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
          if (file) selectFile(file);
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
          title={`Import ${
            pending.tabs.length
          }${pending.tabs.length === 1 ? ' tab?' : ' tabs?'}`}
          onDismiss={close}
        >
          <p className='muted'>
            {count
              ? 'Merge keeps your existing tabs. Replace removes them first.'
              : 'Add these tabs to your schedule.'}{' '}
            {pending.skipped > 0 &&
              `Invalid entries skipped: ${pending.skipped}.`}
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
