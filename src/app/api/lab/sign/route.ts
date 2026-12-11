import type { SignRes } from '@/lib/api/types';
import { json, readBody, reqString, route } from '@/server/http';
import { signSessionHex } from '@/server/issuance';

export const POST = route(async (req) => {
  const body = await readBody(req);
  const s = signSessionHex({ sessionId: reqString(body, 'sessionId'), userId: null, cHex: reqString(body, 'c') });
  return json({ s } satisfies SignRes);
});
