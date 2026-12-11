'use client';

import dynamic from 'next/dynamic';

const SeranganLab = dynamic(() => import('./SeranganLab'), { ssr: false });

export function SeranganLabClient() {
  return <SeranganLab />;
}
