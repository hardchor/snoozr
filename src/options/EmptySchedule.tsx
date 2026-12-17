import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

export default function EmptySchedule() {
  return (
    <section className='empty'>
      <svg viewBox='0 0 320 178' width='300' aria-hidden='true' fill='none'>
        <defs>
          <linearGradient id='sky' x2='0' y2='1'>
            <stop stopColor='#9895FA' />
            <stop offset='1' stopColor='#E1DDFF' />
          </linearGradient>
          <path
            id='spark'
            d='M0 -5Q0 0 5 0Q0 0 0 5Q0 0 -5 0Q0 0 0 -5'
            fill='#fff'
          />
          <path id='fir' d='M0 -36L-7 -16H-4L-10 -1H10L4 -16H7Z' />
        </defs>
        <path d='M45 138A115 115 0 0 1 275 138Z' fill='url(#sky)' />
        <path d='M170 44a27 27 0 1 0 29 36A25 25 0 0 1 170 44' fill='#fff6d5' />
        <use href='#spark' x='125' y='46' />
        <use href='#spark' x='202' y='62' />
        <use href='#spark' x='79' y='83' />
        <use href='#spark' x='149' y='84' />
        <use href='#spark' x='232' y='87' />
        <path d='M31 129Q89 70 148 111T292 118L275 148H43Z' fill='#a49df3' />
        <path d='M32 146Q88 141 160 112T297 125L268 149Z' fill='#7872d9' />
        <path d='M53 142L139 144L173 134L233 139L276 158H61Z' fill='#d2cdff' />
        <path
          d='M29 135Q77 118 117 137L157 146Q104 144 62 156L23 148Z'
          fill='#5a54bd'
        />
        <path d='M154 160Q201 130 266 128L307 151L269 160Z' fill='#47429c' />
        <g fill='#47429c'>
          <use href='#fir' transform='translate(52 136) scale(1.45)' />
          <use href='#fir' x='74' y='134' />
          <use href='#fir' transform='translate(34 142) scale(.8)' />
        </g>
        <g fill='#37337c'>
          <use href='#fir' transform='translate(260 145) scale(1.6)' />
          <use href='#fir' x='279' y='146' />
          <use href='#fir' transform='translate(239 149) scale(.8)' />
        </g>
        <path
          d='M111 153h35m-47 7h21m27 6h32'
          stroke='#a49df3'
          strokeWidth='3'
          strokeLinecap='round'
        />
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
