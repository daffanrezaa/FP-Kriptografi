import type { SessionRes } from '@/lib/api/types';
import { pointHex } from '@/lib/ecc/encoding';
import { json, route } from '@/server/http';
import { openSession } from '@/server/issuance';
import { getLabKey } from '@/server/keys';

// The response carries R only. The nonce k never leaves the server.
export const POST = route(() => {
  const key = getLabKey();
  const s = openSession({ key, userId: null });
  return json({ sessionId: s.sessionId, curve: s.curve, R: pointHex(key.curve, s.R), expiresAt: s.expiresAt } satisfies SessionRes, 201);
});
