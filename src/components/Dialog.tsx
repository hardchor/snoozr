import React, { ReactNode, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
}

export default function Dialog({ title, children, onDismiss }: DialogProps) {
  const element = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = element.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className='modal snoozr-dialog'
      ref={element}
      onCancel={onDismiss}
      aria-labelledby={titleId}
    >
      <div className='modal-box'>
        <div className='dialog-heading'>
          <h2 id={titleId}>{title}</h2>
          <button
            type='button'
            className='icon-btn'
            aria-label='Close'
            onClick={onDismiss}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
      <div className='modal-backdrop'>
        <button
          type='button'
          tabIndex={-1}
          aria-label='Dismiss dialog'
          onClick={onDismiss}
        />
      </div>
    </dialog>
  );
}

export function Confirm({
  title,
  children,
  onDismiss,
  onConfirm,
  action,
}: DialogProps & { onConfirm: () => void; action: string }) {
  return (
    <Dialog title={title} onDismiss={onDismiss}>
      <p className='muted wrap-anywhere'>{children}</p>
      <div className='modal-action'>
        <button type='button' className='btn btn-ghost' onClick={onDismiss}>
          Cancel
        </button>
        <button type='button' className='btn danger' onClick={onConfirm}>
          {action}
        </button>
      </div>
    </Dialog>
  );
}
