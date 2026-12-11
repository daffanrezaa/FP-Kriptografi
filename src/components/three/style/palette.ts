// Role colours shared by the 3D scene and the typeset formulas: who computes or knows a value.
export const palette = {
  client: '#0E7490',
  server: '#D96B06',
  blind: '#7C3AED',
  ok: '#15803D',
  bad: '#DC2626',
} as const;

export type Role = 'client' | 'server' | 'blind' | 'ok' | 'bad' | 'neutral';

export const roleColor: Record<Role, string> = {
  client: palette.client,
  server: palette.server,
  blind: palette.blind,
  ok: palette.ok,
  bad: palette.bad,
  neutral: '#E08A00',
};
