import { ApiError, json, readBody, route } from '@/server/http';
import { getLabConfig, setLabSerialize } from '@/server/lab';

export const GET = route(() => json(getLabConfig()));

export const PUT = route(async (req) => {
  const { serialize } = await readBody(req);
  if (typeof serialize !== 'boolean') throw new ApiError(400, 'BAD_REQUEST', '"serialize" must be a boolean');
  return json(setLabSerialize(serialize));
});
