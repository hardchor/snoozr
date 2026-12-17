import React from 'react';
import {
  AlarmClock,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Calendar,
  Clock3,
  Coffee,
  Flag,
  Hourglass,
  Moon,
  Star,
  Sun,
  Sunrise,
  Volleyball,
} from 'lucide-react';

import { SnoozeIconName } from '../utils/presets';

const icons = {
  clock: Clock3,
  moon: Moon,
  sunrise: Sunrise,
  volleyball: Volleyball,
  briefcase: BriefcaseBusiness,
  alarm: AlarmClock,
  bell: Bell,
  calendar: Calendar,
  hourglass: Hourglass,
  coffee: Coffee,
  sun: Sun,
  star: Star,
  flag: Flag,
  bookmark: Bookmark,
};

export default function PresetIcon({
  name = 'clock',
}: {
  name: SnoozeIconName | undefined;
}) {
  const Icon = icons[name] || Clock3;
  return <Icon size={18} aria-hidden='true' />;
}

export function IconPicker({
  value = 'clock',
  onChange,
}: {
  value: SnoozeIconName | undefined;
  onChange: (name: SnoozeIconName) => void;
}) {
  return (
    <fieldset>
      <legend className='field-name'>Icon</legend>
      <div className='week-grid'>
        {(Object.keys(icons) as SnoozeIconName[]).map((name) => (
          <button
            key={name}
            type='button'
            className='choice'
            title={name}
            aria-label={name}
            aria-pressed={name === value}
            onClick={() => onChange(name)}
          >
            <PresetIcon name={name} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}
