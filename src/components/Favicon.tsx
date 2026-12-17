import React, { useState } from 'react';
import { Globe } from 'lucide-react';

export default function Favicon({ src }: { src: string | undefined }) {
  const [failed, setFailed] = useState<string>();
  return (
    <span className='favicon'>
      {src && failed !== src ? (
        <img
          src={src}
          alt=''
          referrerPolicy='no-referrer'
          onError={() => setFailed(src)}
        />
      ) : (
        <Globe aria-hidden='true' />
      )}
    </span>
  );
}
