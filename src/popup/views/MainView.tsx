import React, { useEffect, useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { CalendarDays, Repeat2 } from 'lucide-react';

import PresetIcon from '../../components/PresetIcon';
import { presetDisplay } from '../../utils/display';
import { calculatePresetWakeTime } from '../../utils/presets';
import { useMinute } from '../../utils/useSchedule';
import { usePopup } from '../draft';

export default function MainView() {
  const { settings, presets, busy, snooze } = usePopup();
  const now = useMinute();
  const options = useMemo(
    () =>
      presets.map((preset) => {
        const preview = presetDisplay(preset, settings, now);
        // Keep calendar rules pinned to the preview. Delays start on activation.
        const activate = () =>
          snooze(
            preset.kind === 'relative'
              ? calculatePresetWakeTime(preset, settings)
              : preview.wake.getTime()
          );
        return { preset, ...preview, activate };
      }),
    [presets, settings, now, snooze]
  );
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
      const option = options[Number(event.key) - 1];
      if (option) {
        event.preventDefault();
        option.activate();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [busy, options]);

  return (
    <section className='quick-view'>
      <div className='quick-heading'>
        <h1>Quick snooze</h1>
        <a href='options.html#presets' target='_blank' rel='noreferrer'>
          {presets.length ? 'Edit presets' : 'Add presets'}
        </a>
      </div>
      <div className='quick-list'>
        {options.map(({ preset, title, when, wake, activate }, i) => (
          <button
            type='button'
            key={preset.id}
            className='quick-action'
            title={`${title} · ${wake.toLocaleString()}`}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
              event.preventDefault();
              const index =
                (i + (event.key === 'ArrowDown' ? 1 : -1) + options.length) %
                options.length;
              event.currentTarget.parentElement
                ?.querySelectorAll('button')
                [index]?.focus();
            }}
            onClick={activate}
            disabled={busy}
            aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
          >
            <PresetIcon name={preset.icon} />
            <span className='flex-1 truncate text-left'>{title}</span>
            <span className='quick-time'>{when}</span>
            {i < 9 && <kbd aria-hidden='true'>{i + 1}</kbd>}
          </button>
        ))}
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
