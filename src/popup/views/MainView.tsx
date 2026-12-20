import React, { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { AlarmClockOff, CalendarDays, History, Repeat2 } from 'lucide-react';

import PresetIcon from '../../components/PresetIcon';
import { RepeatChoice } from '../../types';
import { formatTimeInputHM } from '../../utils/datetime';
import { presetDisplay, shortDate } from '../../utils/display';
import { calculatePresetWakeTime } from '../../utils/presets';
import { getLastSnooze, repeatTime } from '../../utils/repeat';
import { useMinute } from '../../utils/useSchedule';
import { usePopup } from '../draft';

function repeatLabel(last: RepeatChoice, now: number) {
  if ('wakeTime' in last) {
    const date = new Date(last.wakeTime);
    return `${shortDate(date, now)}, ${formatTimeInputHM(date)}`;
  }
  const minutes = last.delayMs / 60000;
  if (minutes < 1) return `${Math.round(minutes * 60)} sec`;
  if (minutes % 1440 === 0)
    return `${minutes / 1440} ${minutes === 1440 ? 'day' : 'days'}`;
  if (minutes % 60 === 0)
    return `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`;
  return `${Math.round(minutes)} min`;
}

export default function MainView() {
  const { settings, presets, busy, snooze, postpone, returned } = usePopup();
  const now = useMinute();
  const [last, setLast] = useState<RepeatChoice>();
  useEffect(() => {
    getLastSnooze().then(setLast);
  }, []);
  const repeat = repeatTime(last, now);
  const options = useMemo(
    () =>
      presets
        .filter(
          (p) =>
            p.id !== 'tomorrow_night' ||
            !presets.some(
              (other) =>
                other.id === 'tonight' &&
                other.rule === 'tonight' &&
                p.rule === 'tomorrow_night' &&
                calculatePresetWakeTime(other, settings, now) ===
                  calculatePresetWakeTime(p, settings, now)
            )
        )
        .map((preset) => {
          const preview = presetDisplay(preset, settings, now);
          // Keep calendar rules pinned to the preview. Delays start on activation.
          const activate = () => {
            if (preset.kind !== 'relative')
              return snooze({ wakeTime: preview.wake.getTime() });
            return snooze({
              delayMs: calculatePresetWakeTime(preset, settings, 0),
            });
          };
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
      {(postpone || repeat) && (
        <div className='quick-context'>
          {postpone && returned && (
            <button
              type='button'
              className='quick-action postpone'
              onClick={postpone}
              disabled={busy}
              title={`Postpone this page for 1 hour · ${returned.title || returned.url}${returned.note ? ` · ${returned.note}` : ''}`}
            >
              <AlarmClockOff size={17} />
              <span className='min-w-0 flex-1 text-left'>
                Not now · This tab
                <span className='hint block truncate'>
                  {returned.title || returned.url}
                  {returned.note && ` · ${returned.note}`}
                </span>
              </span>
              <span className='quick-time'>1 hour</span>
            </button>
          )}
          {last && repeat && (
            <button
              type='button'
              className='quick-action'
              disabled={busy}
              title={`Use the original page title · ${new Date(repeat).toLocaleString()}`}
              onClick={() => {
                if (!repeatTime(last, Date.now())) setLast(undefined);
                snooze({ ...last, repeatLast: true });
              }}
            >
              <History size={17} />
              <span className='flex-1 text-left'>Repeat last snooze</span>
              <span className='quick-time'>{repeatLabel(last, now)}</span>
            </button>
          )}
        </div>
      )}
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
