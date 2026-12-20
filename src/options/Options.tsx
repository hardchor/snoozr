import React, { useEffect, useState } from 'react';
import {
  CircleHelp,
  Code2,
  History,
  Layers,
  MessageSquarePlus,
  Settings2,
  SlidersHorizontal,
} from 'lucide-react';

import { Brand, ThemeButton } from '../components/Brand';
import { ClockContext } from '../utils/clock';
import { useSchedule } from '../utils/useSchedule';
import useSettings from '../utils/useSettings';
import useSnoozePresets from '../utils/useSnoozePresets';
import ManageSnoozedTabs from './ManageSnoozedTabs';
import SnoozePresetsCard from './SnoozePresetsCard';
import SnoozrSettingsCard from './SnoozrSettingsCard';
import TabHistory from './TabHistory';

import './options.css';

const pages = [
  { id: 'tabs', label: 'Snoozed tabs', icon: Layers },
  { id: 'history', label: 'History', icon: History },
  { id: 'presets', label: 'Presets', icon: SlidersHorizontal },
  { id: 'settings', label: 'Settings', icon: Settings2 },
];
const repository = 'https://github.com/hardchor/snoozr';

function currentPage() {
  return pages.find((p) => `#${p.id}` === window.location.hash)?.id ?? 'tabs';
}

export default function Options() {
  const [page, setPage] = useState(currentPage);
  const { tabs, error } = useSchedule();
  const [settings, setSettings, settingsLoading] = useSettings();
  const [presets, setPresets, presetsLoading] = useSnoozePresets();
  useEffect(() => {
    function navigate() {
      setPage(currentPage());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useEffect(() => {
    document.title = `${pages.find((p) => p.id === page)?.label} · Snoozr`;
  }, [page]);

  return (
    <ClockContext.Provider value={settings.clock}>
      <div className='manager'>
        <aside className='sidebar'>
          <div className='sidebar-heading'>
            <a href='#tabs' aria-label='Snoozr home'>
              <Brand />
            </a>
            <ThemeButton />
          </div>
          <nav aria-label='Snoozr'>
            {pages.map(({ id, icon: Icon, label }) => (
              <a
                href={`#${id}`}
                key={id}
                aria-current={page === id ? 'page' : undefined}
              >
                <Icon size={18} />
                {label}
                {id === 'tabs' && tabs && (
                  <span className='count ml-auto'>{tabs.length}</span>
                )}
              </a>
            ))}
          </nav>
          <div className='resources'>
            <a
              href={`${repository}/discussions/new?category=ideas`}
              target='_blank'
              rel='noreferrer'
            >
              <MessageSquarePlus size={16} />
              Suggest a feature
            </a>
            <a
              href={`${repository}/issues/new`}
              target='_blank'
              rel='noreferrer'
            >
              <CircleHelp size={16} />
              Report an issue
            </a>
            <a href={repository} target='_blank' rel='noreferrer'>
              <Code2 size={16} />
              GitHub
              <span className='hint ml-auto'>
                v{chrome.runtime.getManifest().version}
              </span>
            </a>
          </div>
        </aside>
        <main className='workspace'>
          {page === 'tabs' && error && (
            <p role='alert' className='form-error'>
              Could not load snoozed tabs. Reload this page to try again.
            </p>
          )}
          {page === 'tabs' &&
            !error &&
            (tabs && !settingsLoading ? (
              <ManageSnoozedTabs tabs={tabs} settings={settings} />
            ) : (
              <div className='loading-view'>
                <span className='loading loading-spinner' />
              </div>
            ))}
          {page === 'history' && !settingsLoading && (
            <TabHistory
              startOfWeek={settings.calendarStart ?? settings.startOfWeek}
            />
          )}
          {page === 'presets' && (
            <SnoozePresetsCard
              settings={settings}
              presets={presets}
              setPresets={setPresets}
              loading={presetsLoading || settingsLoading}
            />
          )}
          {page === 'settings' && (
            <SnoozrSettingsCard
              presets={presets}
              settings={settings}
              settingsLoading={settingsLoading}
              handleSettingsChange={setSettings}
            />
          )}
        </main>
      </div>
    </ClockContext.Provider>
  );
}
