import { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { CalendarDays, Repeat2 } from 'lucide-react';

import PresetIcon from '../../components/PresetIcon';
import { presetDisplay } from '../../utils/display';
import { calculatePresetWakeTime, SnoozePreset } from '../../utils/presets';
import { useMinute } from '../../utils/useSchedule';
import { usePopup } from '../context';

export default function MainView() {
  const { settings, presets, busy, snooze } = usePopup();
  const now = useMinute();
  function choose(preset: SnoozePreset) {
    return snooze(calculatePresetWakeTime(preset, settings));
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        busy ||
        event.repeat ||
        event.defaultPrevented ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.shiftKey ||
        !/^[1-9]$/.test(event.key) ||
        document.querySelector('dialog[open]')
      )
        return;
      const preset = presets[Number(event.key) - 1];
      if (preset) {
        event.preventDefault();
        void snooze(calculatePresetWakeTime(preset, settings));
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [busy, presets, settings, snooze]);

  return (
    <section className='quick-view'>
      <div className='quick-heading'>
        <h1>Snooze until</h1>
        <a href='options.html#presets' target='_blank' rel='noreferrer'>
          {presets.length ? 'Edit presets' : 'Add presets'}
        </a>
      </div>
      <div className='quick-list'>
        {presets.map((preset, i) => {
          const { title, when, wake } = presetDisplay(preset, settings, now);
          return (
            <button
              type='button'
              key={preset.id}
              className='quick-action'
              title={title + ' · ' + wake.toLocaleString()}
              onClick={() => choose(preset)}
              disabled={busy}
              aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
            >
              <PresetIcon name={preset.icon} />
              <span className='flex-1 truncate text-left'>{title}</span>
              <span className='quick-time'>{when}</span>
              {i < 9 && <kbd aria-hidden='true'>{i + 1}</kbd>}
            </button>
          );
        })}
      </div>
      <div className='more-times'>
        <Link to='/custom-snooze' className='btn'>
          <CalendarDays size={16} />
          Pick a date
        </Link>
        <Link to='/recurring-snooze' className='btn'>
          <Repeat2 size={17} />
          Recurring
        </Link>
      </div>
    </section>
  );
}
