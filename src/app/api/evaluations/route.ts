import type { SubmitEvaluationRes } from '@/lib/api/types';
import { json, readBody, reqInt, reqString, route } from '@/server/http';
import { redeem, type EvaluationItemInput } from '@/server/redeem';

// Deliberately never reads cookies or identity: the token is the only credential.
export const POST = route(async (req) => {
  const body = await readBody(req);
  const res: SubmitEvaluationRes = redeem({
    periodId: reqInt(body, 'periodId'),
    tokenB64: reqString(body, 'token'),
    items: body.items as EvaluationItemInput[], // shape is re-validated inside redeem()
  });
  return json(res, 201);
});
