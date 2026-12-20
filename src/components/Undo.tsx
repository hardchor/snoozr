import React, { useEffect, useState } from 'react';
import { Undo2 } from 'lucide-react';

import { SnoozedTab, UndoReceipt } from '../types';
import changeSnooze from '../utils/snoozes';

export default function Undo({
  tabs,
  disabled,
}: {
  tabs: SnoozedTab[] | null;
  disabled: boolean;
}) {
  const [receipt, setReceipt] = useState<UndoReceipt>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    setReceipt(undefined);
    chrome.storage.local
      .get('undo')
      .then(({ undo }: { undo?: UndoReceipt }) => {
        if (
          !live ||
          !undo ||
          undo.expires <= Date.now() ||
          !undo.ids.every((id) =>
            tabs?.some((t) => t.id === id && !t.wakeStatus)
          )
        )
          return;
        setReceipt(undo);
        timer = window.setTimeout(
          () => setReceipt(undefined),
          undo.expires - Date.now()
        );
      })
      .catch(() => undefined);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [tabs]);
  if (error)
    return (
      <button
        type='button'
        className='form-error'
        title={error}
        onClick={() => setError('')}
      >
        Check snoozed tabs
      </button>
    );
  if (!receipt) return null;
  return (
    <button
      type='button'
      className='btn btn-ghost btn-sm'
      disabled={disabled || busy}
      title={`Undo last snooze (${receipt.ids.length})`}
      onClick={async () => {
        setBusy(true);
        try {
          await changeSnooze({ type: 'undo', token: receipt.token });
          setReceipt(undefined);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'Could not undo');
        } finally {
          setBusy(false);
        }
      }}
    >
      <Undo2 size={15} />
      Undo
    </button>
  );
}
