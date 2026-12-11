import type { SessionRes } from '@/lib/api/types';
import { pointHex } from '@/lib/ecc/encoding';
import { requireRole } from '@/server/auth';
import { ApiError, json, readBody, reqInt, route } from '@/server/http';
import { openSession } from '@/server/issuance';
import { getKeyForPeriod } from '@/server/keys';

export const POST = route(async (req) => {
  const user = requireRole(req, 'mahasiswa');
  const key = getKeyForPeriod(reqInt(await readBody(req), 'periodId'));
  if (key.periodKind !== 'real') throw new ApiError(422, 'WRONG_PERIOD_KIND', 'Gunakan /api/lab untuk periode latihan');
  const s = openSession({ key, userId: user.id });
  return json({ sessionId: s.sessionId, curve: s.curve, R: pointHex(key.curve, s.R), expiresAt: s.expiresAt } satisfies SessionRes, 201);
});
