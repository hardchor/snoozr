import React from 'react';
import { Link } from '@tanstack/react-router';

export default function NotFoundView() {
  return (
    <Link className='btn btn-ghost' to='/'>
      Back to snooze times
    </Link>
  );
}
