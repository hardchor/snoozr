import React from 'react';

import { ClockContext, twelveHour } from '../utils/clock';

export default function TimeField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (time: string) => void;
  label: string;
}) {
  const [hours, minutes] = value.split(':');
  const twelve = twelveHour(React.useContext(ClockContext));
  const pm = Number(hours) >= 12;
  const padded = (n: number) => String(n).padStart(2, '0');
  function options(count: number) {
    return Array.from({ length: count }, (_, i) =>
      String(i).padStart(2, '0')
    ).map((n) => <option key={n}>{n}</option>);
  }
  return (
    <fieldset className='time-field'>
      <legend className='field-name'>{label}</legend>
      <div className='time-controls'>
        <select
          aria-label={`${label} hours`}
          value={twelve ? padded(Number(hours) % 12 || 12) : hours}
          onChange={(e) =>
            onChange(
              `${twelve ? padded((Number(e.target.value) % 12) + (pm ? 12 : 0)) : e.target.value}:${minutes}`
            )
          }
        >
          {twelve
            ? Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={padded(i + 1)}>
                  {i + 1}
                </option>
              ))
            : options(24)}
        </select>
        <span>:</span>
        <select
          aria-label={`${label} minutes`}
          value={minutes}
          onChange={(e) => onChange(`${hours}:${e.target.value}`)}
        >
          {options(60)}
        </select>
        {twelve && (
          <select
            aria-label={`${label} AM/PM`}
            value={pm ? 'PM' : 'AM'}
            onChange={(e) =>
              onChange(
                `${padded((Number(hours) % 12) + (e.target.value === 'PM' ? 12 : 0))}:${minutes}`
              )
            }
          >
            <option>AM</option>
            <option>PM</option>
          </select>
        )}
      </div>
    </fieldset>
  );
}
