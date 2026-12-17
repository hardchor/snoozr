import React from 'react';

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
          value={hours}
          onChange={(e) => onChange(`${e.target.value}:${minutes}`)}
        >
          {options(24)}
        </select>
        <span>:</span>
        <select
          aria-label={`${label} minutes`}
          value={minutes}
          onChange={(e) => onChange(`${hours}:${e.target.value}`)}
        >
          {options(60)}
        </select>
      </div>
    </fieldset>
  );
}
