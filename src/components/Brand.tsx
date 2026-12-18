import React from 'react';
import { Moon, Sun } from 'lucide-react';

import useTheme from '../utils/useTheme';

export function Catnap() {
  return (
    <>
      <path
        fill='var(--gold)'
        d='M16 36C16 31.7 18.18 27.1 20.66 24.36C20.8 19.72 22.8 13.26 25.13 12.6C27.41 11.96 32.12 14.92 35.41 18.52C39.44 17.76 43.46 18.26 46.5 19.61C50.07 16.7 55.47 13.7 57.51 14.54C60.34 15.71 59.13 23.45 57.55 26.95Q60 31 59.85 37L43 49L26 48Z'
      />
      <path
        fill='var(--violet)'
        d='M27.88 2.8C30.1 2.55 30.98 5.35 28.77 6.29C19.52 10.25 12.48 16.69 12.48 25.12C12.48 35.02 21.89 43.64 33.44 43.64C46.98 43.64 52.15 32.99 58.2 32.99C61 32.99 62.86 35.5 62.07 38.63C58.56 52.5 46.19 61.34 32.07 61.34C15.49 61.34 1.7 48.51 1.7 31.87C1.7 16.1 14.75 4.3 27.88 2.8Z'
      />
      <path
        fill='#241844'
        d='M24.28 28.86C26.18 31.58 29.19 32.2 32.4 30.75C33.53 30.25 34.12 31.04 33.51 32.12C32.4 34.02 29.55 34.93 26.82 34.28C23.74 33.57 22.35 31.18 22.7 29.25C22.86 28.33 23.7 28.04 24.28 28.86ZM39.95 31.96C42.67 34.35 45.93 34.75 49.08 32.25C49.96 31.54 50.88 32.26 50.51 33.36C49.73 35.71 47.29 37.2 44.16 37.02C41.16 36.86 38.87 35.07 38.53 32.88C38.37 31.81 39.19 31.29 39.95 31.96Z'
      />
    </>
  );
}

export function Brand() {
  return (
    <svg
      className='brand'
      role='img'
      aria-label='Snoozr'
      width='140'
      height='36'
      viewBox='0 0 342 88'
      fill='none'
    >
      <g transform='translate(2 2) scale(1.3125)'>
        <Catnap />
      </g>
      <g
        transform='translate(98 15.4)'
        stroke='currentColor'
        strokeWidth='9.15'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M37 13C33.92 9.02 29.6 7 22.88 7C14.55 7 9 10.77 9 16.65C9 30.8 38.46 23.62 38.46 39.05C38.46 45.46 32.69 50 23.19 50C15.94 50 10.48 47.32 6.99 43.27' />
        <path d='M51.47 18.22V49.1M51.47 32.55C51.47 23.89 57.12 17.68 65.21 17.68C72.93 17.68 77.17 22.95 77.17 31V49.1' />
        <circle cx='106.42' cy='33.84' r='16.21' />
        <circle cx='151.98' cy='33.84' r='16.21' />
        <path d='M181.62 18.58H206.51L180.84 49.08H207.6' />
        <path d='M221.15 18.41V49.16M221.15 34.18C221.15 25.12 227.04 17.94 236.92 17.94' />
      </g>
    </svg>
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
