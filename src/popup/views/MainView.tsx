import React, { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlarmClock,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Calendar,
  ClockFading,
  Coffee,
  Flag,
  Hourglass,
  Moon,
  Pencil,
  RotateCcw,
  Settings,
  Star,
  Sun,
  Sunrise,
  Volleyball,
} from 'lucide-react';

import EditTabMetaModal from '../../components/EditTabMetaModal';
import { SnoozeOption } from '../../types';
import { buildPresetTitle, calculatePresetWakeTime } from '../../utils/presets';
import changeSnooze from '../../utils/snoozes';
import { getCurrentTab } from '../../utils/tabs';
import useSettings from '../../utils/useSettings';
import useSnoozePresets from '../../utils/useSnoozePresets';
import useTheme from '../../utils/useTheme';

function MainView(): React.ReactElement {
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<chrome.tabs.Tab | null>(null);
  const [loading, setLoading] = useState(true);
  const { theme, toggleTheme } = useTheme();
  const [settings] = useSettings();
  const [presets] = useSnoozePresets();
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState<string>('');
  const [editedNote, setEditedNote] = useState<string>('');
  const toggleEdit = (): void => {
    setIsEditing((prev) => {
      const next = !prev;
      if (next && !editedTitle && activeTab?.title) {
        setEditedTitle(activeTab.title);
      }
      return next;
    });
  };

  useEffect(() => {
    const fetchTab = async (): Promise<void> => {
      try {
        const tab = await getCurrentTab();
        setActiveTab(tab);
      } finally {
        setLoading(false);
      }
    };

    fetchTab();
  }, []);

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const snoozeOptions: SnoozeOption[] = presets.map((preset) => {
    const label = buildPresetTitle(preset, settings, now);
    const wakeTime = calculatePresetWakeTime(preset, settings, now);
    // Map icon name to lucide icon component
    const iconMap: Record<
      string,
      React.ComponentType<{ className?: string; strokeWidth?: number }>
    > = {
      alarm: AlarmClock,
      bell: Bell,
      bookmark: Bookmark,
      clock: ClockFading,
      moon: Moon,
      calendar: Calendar,
      sunrise: Sunrise,
      sun: Sun,
      star: Star,
      flag: Flag,
      hourglass: Hourglass,
      coffee: Coffee,
      volleyball: Volleyball,
      briefcase: BriefcaseBusiness,
    };
    return {
      id: preset.id,
      label,
      wakeTime,
      icon: iconMap[preset.icon || 'clock'],
    };
  });

  const handleSnooze = async (option: SnoozeOption): Promise<void> => {
    if (!activeTab || !activeTab.id) return;

    const { wakeTime } = option;
    const titleFromEditor = editedTitle.trim();
    const noteFromEditor = editedNote.trim();
    const tabInfo = {
      url: activeTab.url,
      title: titleFromEditor || activeTab.title,
      favicon: activeTab.favIconUrl,
      note: noteFromEditor ? noteFromEditor.slice(0, 300) : undefined,
      createdAt: Date.now(),
      wakeTime,
    };

    try {
      await changeSnooze({
        type: 'create',
        source: activeTab.id,
        tab: tabInfo,
      });
      window.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not snooze the tab.');
    }
  };

  if (loading) {
    return (
      <div className='flex min-h-[300px] items-center justify-center'>
        <span className='loading loading-spinner loading-lg' />
      </div>
    );
  }

  return (
    <div className='card bg-base-100 mx-auto w-full max-w-sm min-w-[20rem] shadow-xl'>
      <div className='card-body p-5'>
        {error && (
          <div role='alert' className='alert alert-error'>
            {error}
          </div>
        )}
        <div className='mb-4 flex items-center justify-between'>
          <h2 className='card-title text-primary flex items-center'>
            <svg
              className='mr-2 h-6 w-6'
              viewBox='0 0 24 24'
              fill='none'
              xmlns='http://www.w3.org/2000/svg'
            >
              <circle
                cx='12'
                cy='12'
                r='9'
                stroke='currentColor'
                strokeWidth='2'
              />
              <path
                d='M12 7V12L15 15'
                stroke='currentColor'
                strokeWidth='2'
                strokeLinecap='round'
              />
            </svg>
            Snoozr
          </h2>
          <button
            type='button'
            className='btn btn-circle btn-ghost btn-sm'
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'silk' ? 'dark' : 'light'} mode`}
          >
            {theme === 'silk' ? '🌙' : '☀️'}
          </button>
        </div>

        {activeTab && (
          <div className='card card-border'>
            <div className='card-body'>
              <div className='mb-2 flex w-full items-center'>
                {activeTab.favIconUrl && (
                  <img
                    src={activeTab.favIconUrl}
                    alt='Tab favicon'
                    className='mr-3 h-5 w-5'
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
                <span className='flex-1 truncate text-sm font-medium'>
                  {editedTitle || activeTab.title}
                </span>
                <button
                  type='button'
                  className='btn btn-ghost btn-xs ml-2'
                  onClick={toggleEdit}
                  aria-label='Edit title and note'
                  title='Edit title and note'
                >
                  <Pencil className='h-3.5 w-3.5' strokeWidth={2} />
                </button>
              </div>
              <EditTabMetaModal
                open={isEditing}
                titleValue={editedTitle}
                noteValue={editedNote}
                setTitleValue={setEditedTitle}
                setNoteValue={setEditedNote}
                onClear={() => {
                  setEditedTitle('');
                  setEditedNote('');
                  setIsEditing(false);
                }}
                onClose={() => setIsEditing(false)}
              />
            </div>
          </div>
        )}

        <div className='space-y-2'>
          {snoozeOptions.map((option) => (
            <div key={option.id} className='card'>
              <button
                type='button'
                className='btn btn-block border-base-300 bg-base-200 hover:bg-base-300 justify-start'
                onClick={() => handleSnooze(option)}
              >
                {option.icon && (
                  <option.icon
                    className='text-accent mr-2 h-5 w-5'
                    strokeWidth={2}
                  />
                )}
                <span className='text-left leading-tight'>
                  {option.label}
                  <span className='block text-xs font-normal'>
                    {Number.isFinite(option.wakeTime) && option.wakeTime > now
                      ? new Date(option.wakeTime).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : 'Invalid time'}
                  </span>
                </span>
              </button>
            </div>
          ))}

          {/* Custom Date/Time button */}
          <div className='card'>
            <Link
              to='/custom-snooze'
              className='btn btn-block border-base-300 bg-base-200 hover:bg-base-300 justify-start'
              viewTransition={{ types: ['slide-left'] }}
            >
              <Calendar className='text-accent mr-2 h-5 w-5' strokeWidth={2} />
              Pick a Date/Time
            </Link>
          </div>

          {/* Recurring Snooze button */}
          <div className='card'>
            <Link
              to='/recurring-snooze'
              className='btn btn-block border-base-300 bg-base-200 hover:bg-base-300 justify-start'
              viewTransition={{ types: ['slide-left'] }}
            >
              <RotateCcw className='text-accent mr-2 h-5 w-5' strokeWidth={2} />
              Recurring Snooze
            </Link>
          </div>
        </div>

        <div className='mt-4 text-center'>
          <a
            href='options.html'
            target='_blank'
            className='link link-primary inline-flex items-center text-sm'
          >
            <Settings className='mr-1 h-4 w-4' strokeWidth={2} />
            Manage snoozed tabs
          </a>
        </div>
      </div>
    </div>
  );
}

export default MainView;
