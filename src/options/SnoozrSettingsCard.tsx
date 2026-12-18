import React, { useRef, useState } from 'react';
import { ArrowUpRight, Check, Moon, Sunrise } from 'lucide-react';

import TimeField from '../components/TimeField';
import { dayNames } from '../utils/display';
import { SnoozrSettings } from '../utils/settings';

const shortcutsUrl = 'chrome://extensions/shortcuts';

interface Props {
  settings: SnoozrSettings;
  settingsLoading: boolean;
  handleSettingsChange: (change: Partial<SnoozrSettings>) => Promise<void>;
}

export default function SnoozrSettingsCard({
  settings,
  settingsLoading,
  handleSettingsChange,
}: Props) {
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>();
  const [shortcutError, setShortcutError] = useState(false);
  const outstanding = useRef(0);
  async function change(update: Partial<SnoozrSettings>) {
    if (!outstanding.current) setStatus('saving');
    outstanding.current += 1;
    try {
      await handleSettingsChange(update);
    } catch {
      setStatus('error');
    } finally {
      outstanding.current -= 1;
      if (!outstanding.current)
        setStatus((previous) => (previous === 'error' ? 'error' : 'saved'));
    }
  }
  if (settingsLoading)
    return (
      <div className='loading-view'>
        <span className='loading loading-spinner' />
      </div>
    );
  return (
    <section className='preferences'>
      <div className='page-heading'>
        <h1>Settings</h1>
        <span className='hint flex items-center gap-1' role='status'>
          {status === 'saved' && (
            <>
              <Check size={15} /> Saved
            </>
          )}
          {status === 'saving' && 'Saving…'}
          {status === 'error' && (
            <span className='form-error'>Could not save. Try again.</span>
          )}
        </span>
      </div>
      <div className='setting-item'>
        <div>
          <h2>When tabs wake</h2>
          <p>Keep your current tab active when a snoozed page returns.</p>
        </div>
        <label className='background-toggle'>
          <input
            type='checkbox'
            className='toggle toggle-primary'
            checked={settings.openInBg}
            onChange={(e) => change({ openInBg: e.target.checked })}
          />
          Open in the background
        </label>
      </div>
      <div className='setting-item'>
        <div>
          <h2>Daily schedule</h2>
          <p>Presets use these times for mornings and evenings.</p>
        </div>
        <div className='setting-pair'>
          <div>
            <Sunrise />
            <TimeField
              value={settings.startOfDay}
              label='Start of day'
              onChange={(startOfDay) => change({ startOfDay })}
            />
          </div>
          <div>
            <Moon />
            <TimeField
              value={settings.endOfDay}
              label='End of day'
              onChange={(endOfDay) => change({ endOfDay })}
            />
          </div>
        </div>
      </div>
      <div className='setting-item'>
        <div>
          <h2>Week and weekend</h2>
          <p>
            Choose which days start your week and weekend. Snoozr uses these for
            weekday repeats.
          </p>
        </div>
        <div className='setting-pair'>
          {(['startOfWeek', 'startOfWeekend'] as const).map((key) => (
            <label key={key} className='field'>
              {key === 'startOfWeek' ? 'Week starts' : 'Weekend starts'}
              <select
                className='select'
                value={settings[key]}
                onChange={(e) => change({ [key]: Number(e.target.value) })}
              >
                {dayNames.map((day, i) => (
                  <option key={day} value={i}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
      <div className='setting-item'>
        <div>
          <h2>Keyboard shortcuts</h2>
          <p>Choose shortcuts to open Snoozr and repeat your last snooze.</p>
        </div>
        <div>
          <button
            type='button'
            className='btn'
            onClick={async () => {
              setShortcutError(false);
              try {
                await chrome.tabs.create({ url: shortcutsUrl });
              } catch {
                setShortcutError(true);
              }
            }}
          >
            Configure shortcuts
            <ArrowUpRight size={16} aria-hidden='true' />
          </button>
          {shortcutError && (
            <p role='alert'>
              Open <code>{shortcutsUrl}</code> in a new tab.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
