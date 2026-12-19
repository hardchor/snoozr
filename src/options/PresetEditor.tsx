import { useState } from 'react';

import Dialog from '../components/Dialog';
import PresetIcon, { IconPicker } from '../components/PresetIcon';
import { presetDisplay } from '../utils/display';
import { SnoozePreset, SnoozeRule } from '../utils/presets';
import { SnoozrSettings } from '../utils/settings';
import { useMinute } from '../utils/useSchedule';

interface Props {
  preset: SnoozePreset;
  exists: boolean;
  settings: SnoozrSettings;
  error: boolean;
  onDismiss: () => void;
  onSave: (preset: SnoozePreset) => Promise<void>;
}

export default function PresetEditor({
  preset,
  exists,
  settings,
  error,
  onDismiss,
  onSave,
}: Props) {
  const [draft, setDraft] = useState(preset);
  const [busy, setBusy] = useState(false);
  const now = useMinute();
  const { title, when, wake } = presetDisplay(draft, settings, now);
  const valid = Number.isFinite(wake.getTime()) && wake.getTime() > now;
  function changeKind(kind: SnoozePreset['kind']) {
    if (kind === 'rule')
      setDraft({
        ...draft,
        kind,
        rule: preset.rule ?? 'tomorrow',
        relative: undefined,
      });
    else
      setDraft({
        ...draft,
        kind,
        relative: preset.relative ?? { hours: 1 },
        rule: undefined,
      });
  }
  return (
    <Dialog title={exists ? 'Edit preset' : 'Add preset'} onDismiss={onDismiss}>
      <form
        className='form-stack preset-editor'
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !valid || !draft.titleTemplate.trim()) return;
          setBusy(true);
          await onSave({ ...draft, titleTemplate: draft.titleTemplate.trim() });
          setBusy(false);
        }}
      >
        <label className='field'>
          Preset name
          <input
            required
            className='input'
            placeholder='For example, After lunch'
            value={draft.titleTemplate}
            onChange={(e) =>
              setDraft({ ...draft, titleTemplate: e.target.value })
            }
          />
        </label>
        <details>
          <summary>Use a time or day in the name</summary>
          <p className='mt-1'>
            {draft.kind === 'relative'
              ? 'Try “In {hours} hours” or “In {days} days”.'
              : 'Use {startOfDay}, {endOfDay}, {startOfWeekName} or {startOfWeekendName}.'}
          </p>
        </details>

        <label className='field'>
          Wake this tab
          <select
            className='select'
            value={draft.kind}
            onChange={(e) => changeKind(e.target.value as SnoozePreset['kind'])}
          >
            <option value='relative'>After a delay</option>
            <option value='rule'>At a scheduled time</option>
          </select>
        </label>
        {draft.kind === 'relative' ? (
          <div className='grid grid-cols-2 gap-3'>
            {(['days', 'hours'] as const).map((key) => (
              <label key={key} className='field'>
                {key === 'days' ? 'Days' : 'Hours'}
                <input
                  className='input'
                  type='number'
                  min={0}
                  step={key === 'hours' ? 'any' : 1}
                  value={draft.relative?.[key] ?? ''}
                  placeholder='0'
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      relative: {
                        ...draft.relative,
                        [key]:
                          e.target.value === ''
                            ? undefined
                            : Number(e.target.value),
                      },
                    })
                  }
                />
              </label>
            ))}
          </div>
        ) : (
          <label className='field'>
            Schedule
            <select
              className='select'
              value={draft.rule}
              onChange={(e) =>
                setDraft({ ...draft, rule: e.target.value as SnoozeRule })
              }
            >
              <option value='tonight'>End of day</option>
              <option value='tomorrow'>Tomorrow morning</option>
              <option value='weekend'>Start of weekend</option>
              <option value='next_week'>Start of next week</option>
            </select>
          </label>
        )}
        <IconPicker
          value={draft.icon}
          onChange={(icon) => setDraft({ ...draft, icon })}
        />
        {valid ? (
          <div className='preset-preview'>
            <PresetIcon name={draft.icon} />
            <span className='flex-1 truncate font-medium'>
              {title || 'Preset name'}
            </span>
            <span>{when}</span>
          </div>
        ) : (
          <p className='form-error'>Choose a delay greater than zero.</p>
        )}
        {error && (
          <p role='alert' className='form-error'>
            Could not save your preset.
          </p>
        )}
        <div className='modal-action'>
          <button type='button' className='btn btn-ghost' onClick={onDismiss}>
            Cancel
          </button>
          <button
            type='submit'
            className='btn btn-primary'
            disabled={busy || !draft.titleTemplate.trim() || !valid}
          >
            Save preset
          </button>
        </div>
      </form>
    </Dialog>
  );
}
