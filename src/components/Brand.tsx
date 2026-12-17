import React from 'react';
import { Moon, Sun } from 'lucide-react';

import useTheme from '../utils/useTheme';

export function Brand() {
  return (
    <span className='brand'>
      <svg
        aria-hidden='true'
        width='36'
        height='36'
        viewBox='0 0 40 40'
        fill='none'
      >
        <path
          d='M37 23.2A17.6 17.6 0 1 1 17.3 2.8c1-.1 1.4 1.1.8 1.8A14 14 0 0 0 35.5 22c.9-.5 1.7.2 1.5 1.2Z'
          fill='currentColor'
        />
        <path
          d='M29 2c1.4 6 2 6.7 7.8 8-5.8 1.2-6.5 2-7.8 8-1.3-6-2-6.8-7.8-8C27 8.7 27.6 8 29 2Z'
          fill='currentColor'
        />
        <path
          d='M12 19v7l6 2'
          stroke='white'
          strokeWidth='2.6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </svg>
      Snoozr
    </span>
  );
}

export function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  const label =
    theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button
      type='button'
      className='icon-btn'
      onClick={toggleTheme}
      title={label}
      aria-label={label}
    >
      {theme === 'dark' ? <Sun /> : <Moon />}
    </button>
  );
}
