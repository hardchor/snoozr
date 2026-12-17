import React, { useState } from 'react';

import Dialog from './Dialog';

interface Details {
  title: string;
  note: string;
}

interface FieldsProps {
  details: Details;
  onChange: (next: Details) => void;
}

export function TabFields({ details, onChange }: FieldsProps) {
  return (
    <>
      <label className='field'>
        Page title
        <input
          type='text'
          className='input'
          placeholder='Use the original title'
          maxLength={200}
          value={details.title}
          onChange={(e) => onChange({ ...details, title: e.target.value })}
        />
      </label>
      <label className='field'>
        <span className='flex items-center justify-between'>
          Note <span className='hint'>{details.note.length}/300</span>
        </span>
        <textarea
          className='textarea'
          rows={3}
          placeholder='What do you want to remember?'
          maxLength={300}
          value={details.note}
          onChange={(e) => onChange({ ...details, note: e.target.value })}
        />
      </label>
    </>
  );
}

export default function EditTabMetaModal({
  details,
  onChange,
  onDismiss,
}: FieldsProps & { onDismiss: () => void }) {
  const [draft, setDraft] = useState(details);
  return (
    <Dialog title='Edit title and note' onDismiss={onDismiss}>
      <form
        className='form-stack'
        onSubmit={(e) => {
          e.preventDefault();
          onChange(draft);
        }}
      >
        <TabFields details={draft} onChange={setDraft} />
        <div className='modal-action'>
          <button
            className='btn btn-ghost mr-auto'
            type='button'
            onClick={() => setDraft({ title: '', note: '' })}
          >
            Clear
          </button>
          <button className='btn btn-ghost' type='button' onClick={onDismiss}>
            Cancel
          </button>
          <button className='btn btn-primary' type='submit'>
            Done
          </button>
        </div>
      </form>
    </Dialog>
  );
}
