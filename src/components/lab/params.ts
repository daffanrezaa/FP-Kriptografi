import type { Role } from '@/components/three/style/palette';

/**
 * Colours for typeset formulas, matching the stars in the scene: who computes or knows each value
 * (server = BAA, client = student, blind = the student's blinding factors, neutral = public parameters).
 */
export const BLIND_COLORS: Record<string, Role> = {
  G: 'neutral',
  n: 'neutral',
  x: 'server',
  X: 'server',
  k: 'server',
  R: 'server',
  a: 'blind',
  b: 'blind',
  'R′': 'client',
  m: 'client',
  'c′': 'client',
  c: 'server',
  s: 'server',
  's′': 'client',
};

export const CURVE_COLORS: Record<string, Role> = { P: 'client', Q: 'server', R: 'ok', m: 'blind', G: 'neutral' };
