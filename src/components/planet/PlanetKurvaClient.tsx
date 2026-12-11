'use client';

import dynamic from 'next/dynamic';

const PlanetKurva = dynamic(() => import('./PlanetKurva'), { ssr: false });

export function PlanetKurvaClient() {
  return <PlanetKurva />;
}
