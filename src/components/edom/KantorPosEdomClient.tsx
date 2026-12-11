'use client';

import dynamic from 'next/dynamic';

const KantorPosEdom = dynamic(() => import('./KantorPosEdom'), { ssr: false });

export function KantorPosEdomClient() {
  return <KantorPosEdom />;
}
