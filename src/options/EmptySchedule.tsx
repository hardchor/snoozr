import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { Catnap } from '../components/Brand';

export default function EmptySchedule() {
  return (
    <section className='empty'>
      <svg viewBox='0 0 340 190' width='324' aria-hidden='true' fill='none'>
        <defs>
          <clipPath id='landscape'>
            <path d='M37 139a133 133 0 0 1 266 0V150L170 183L37 150Z' />
          </clipPath>
          <path id='star' d='M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7' />
          <path id='pine' d='M0-40L-8-17H-5L-11 0H11L5-17H8Z' />
        </defs>
        <g clipPath='url(#landscape)'>
          <path fill='#382962' d='M37 6H303V140H37Z' />
          <g fill='#fff0c7'>
            <use href='#star' x='98' y='60' />
            <use href='#star' x='236' y='79' />
            <circle cx='125' cy='36' r='1.5' />
            <circle cx='75' cy='81' r='1.6' />
            <circle cx='113' cy='92' r='1.4' />
            <circle cx='207' cy='31' r='1.4' />
            <circle cx='264' cy='88' r='1.6' />
          </g>
          <use href='#star' x='243' y='51' fill='var(--gold)' />
          <g transform='translate(122 20) scale(1.5)'>
            <Catnap />
          </g>
          <path
            d='M30 134L89 96L158 131L238 96L308 126V155H30Z'
            fill='#7561c8'
          />
          <path
            d='M31 108Q94 105 170 151Q230 113 310 102V152H31Z'
            fill='#513f99'
          />
          <path d='M66 142H270V184H66Z' fill='#aa9afa' />
          <path
            d='M114 154h23m26 6h13m29-6h17m-73 16h20'
            stroke='#e2d9ff'
            strokeWidth='3'
            strokeLinecap='round'
          />
          <path d='M85 139v-11q0-5 5-5h107q11 0 21 9l8 7Z' fill='#fff2d6' />
          <path
            d='M90 130h107'
            stroke='#483783'
            strokeWidth='5'
            strokeDasharray='8 3'
          />
          <path
            d='M101 130h8m25 0h8m14 0h8m14 0h8'
            stroke='var(--gold)'
            strokeWidth='5'
          />
          <path d='M85 137h138' stroke='var(--gold)' strokeWidth='3' />
          <path
            fill='#291e52'
            d='M58 139H282V184H238V170A21 21 0 0 0 196 170V184H191V170A21 21 0 0 0 149 170V184H144V170A21 21 0 0 0 102 170V184H58Z'
          />
        </g>
        <g fill='#291e52'>
          <path d='M14 150Q63 114 120 171L65 159Q38 165 14 150M220 171Q277 114 326 150Q302 165 275 159Z' />
          <use href='#pine' transform='translate(54 147) scale(1.4)' />
          <use href='#pine' x='76' y='145' />
          <use href='#pine' transform='translate(34 150) scale(.8)' />
          <use href='#pine' transform='translate(274 145) scale(1.65)' />
          <use href='#pine' x='251' y='146' />
          <use href='#pine' x='295' y='147' />
        </g>
      </svg>
      <h2>No snoozed tabs yet</h2>
      <p>
        Click Snoozr in your browser toolbar and pick a time to bring a page
        back.
      </p>
      <a className='btn' href='#presets'>
        <SlidersHorizontal size={16} />
        Customize presets
      </a>
    </section>
  );
}
