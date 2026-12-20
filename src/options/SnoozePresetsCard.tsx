import React, { useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';

import { Confirm } from '../components/Dialog';
import PresetIcon from '../components/PresetIcon';
import { presetDisplay } from '../utils/display';
import { DEFAULT_SNOOZE_PRESETS, SnoozePreset } from '../utils/presets';
import { SnoozrSettings } from '../utils/settings';
import { useMinute } from '../utils/useSchedule';
import PresetEditor from './PresetEditor';

function description(preset: SnoozePreset) {
  if (preset.kind === 'rule')
    return {
      tonight: 'End of day',
      tomorrow_night: 'Tomorrow night',
      tomorrow: 'Start of day',
      weekend: 'Start of weekend',
      next_week: 'Start of week',
    }[preset.rule ?? 'tomorrow'];
  const { hours, days } = preset.relative ?? {};
  return `${[
    days && days + (days === 1 ? ' day' : ' days'),
    hours && hours + (hours === 1 ? ' hour' : ' hours'),
  ]
    .filter(Boolean)
    .join(' ')} from now`;
}

interface Props {
  settings: SnoozrSettings;
  presets: SnoozePreset[];
  setPresets: (items: SnoozePreset[]) => Promise<void>;
  loading: boolean;
}

function Row({
  preset,
  title,
  when,
  onRemove,
  onEdit,
}: {
  preset: SnoozePreset;
  title: string;
  when: string;
  onRemove: () => void;
  onEdit: () => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: preset.id });
  return (
    <div
      ref={setNodeRef}
      className='preset-row'
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 1 : undefined,
        opacity: isDragging ? 0.8 : 1,
      }}
    >
      <button
        type='button'
        className='icon-btn grip'
        aria-label={`Reorder ${title}`}
        title='Drag to reorder, or press Space and use the arrow keys'
        ref={setActivatorNodeRef}
        // dnd-kit supplies the handle’s ARIA attributes and active sensor events.
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...attributes}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...listeners}
      >
        <GripVertical />
      </button>
      <div className='preset-symbol'>
        <PresetIcon name={preset.icon} />
      </div>
      <div className='min-w-0 flex-1'>
        <div className='preset-name truncate' title={title}>
          {title}
        </div>
        <div className='hint truncate'>{description(preset)}</div>
      </div>
      <span className='preset-time'>{when}</span>
      <div className='row-actions'>
        <button
          type='button'
          className='icon-btn'
          title='Edit preset'
          aria-label={`Edit ${title}`}
          onClick={onEdit}
        >
          <Pencil />
        </button>
        <button
          type='button'
          className='icon-btn delete'
          title='Remove preset'
          aria-label={`Remove ${title}`}
          onClick={onRemove}
        >
          <Trash2 />
        </button>
      </div>
    </div>
  );
}

export default function SnoozePresetsCard({
  settings,
  presets,
  setPresets,
  loading,
}: Props) {
  const [editing, setEditing] = useState<SnoozePreset>();
  const [confirm, setConfirm] = useState<SnoozePreset | 'reset'>();
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const now = useMinute();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 10 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  async function save(next: SnoozePreset[]) {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      await setPresets(next);
      setEditing(undefined);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  const reorder = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = presets.findIndex((p) => p.id === active.id);
    const to = presets.findIndex((p) => p.id === over.id);
    if (from >= 0 && to >= 0) save(arrayMove(presets, from, to));
  };
  const exists = presets.some((p) => p.id === editing?.id);
  if (loading)
    return (
      <div className='loading-view'>
        <span className='loading loading-spinner' />
      </div>
    );
  return (
    <section>
      <fieldset disabled={saving} aria-busy={saving} className='min-w-0'>
        <div className='page-heading'>
          <h1>Presets</h1>
          <button
            type='button'
            className='btn btn-primary'
            onClick={() =>
              setEditing({
                id: `custom_${Date.now()}`,
                kind: 'relative',
                titleTemplate: '',
                relative: { hours: 1 },
                icon: 'clock',
              })
            }
          >
            <Plus size={16} />
            Add preset
          </button>
        </div>
        <p className='page-summary'>
          Drag presets to change their order in the popup. Keys 1–9 follow this
          order.
        </p>
        {error && !editing && (
          <p role='alert' className='form-error'>
            Could not save your presets. Try again.
          </p>
        )}
        <DndContext sensors={sensors} onDragEnd={reorder}>
          <SortableContext
            disabled={saving}
            items={presets.map((p) => p.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className='preset-list'>
              {presets.length === 0 && (
                <p className='muted py-8'>
                  No presets. You can still pick a date or set a recurring
                  snooze.
                </p>
              )}
              {presets.map((p) => {
                const { title, when } = presetDisplay(p, settings, now);
                return (
                  <Row
                    key={p.id}
                    preset={p}
                    title={title}
                    when={when}
                    onEdit={() => setEditing(p)}
                    onRemove={() => setConfirm(p)}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
        <div className='preset-footer'>
          <a
            className='text-primary text-[13px] font-medium hover:underline'
            href='#settings'
          >
            Change day and week settings
          </a>
          <button
            type='button'
            className='btn btn-ghost muted'
            onClick={() => setConfirm('reset')}
          >
            <RotateCcw size={15} />
            Restore defaults
          </button>
        </div>
      </fieldset>
      {confirm && (
        <Confirm
          title={
            confirm === 'reset'
              ? 'Restore default presets?'
              : 'Remove this preset?'
          }
          action={confirm === 'reset' ? 'Restore defaults' : 'Remove'}
          onDismiss={() => setConfirm(undefined)}
          onConfirm={() => {
            setConfirm(undefined);
            save(
              confirm === 'reset'
                ? DEFAULT_SNOOZE_PRESETS
                : presets.filter((p) => p.id !== confirm.id)
            );
          }}
        >
          {confirm === 'reset'
            ? 'This replaces your presets with the original five.'
            : `This removes “${
                presetDisplay(confirm, settings, now).title
              }” from the popup.`}{' '}
          Scheduled tabs won’t change.
        </Confirm>
      )}
      {editing && (
        <PresetEditor
          preset={editing}
          exists={exists}
          settings={settings}
          error={error}
          onDismiss={() => {
            setEditing(undefined);
            setError(false);
          }}
          onSave={(draft) =>
            save(
              exists
                ? presets.map((p) => (p.id === draft.id ? draft : p))
                : [...presets, draft]
            )
          }
        />
      )}
    </section>
  );
}
