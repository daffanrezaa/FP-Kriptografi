import { requireRole } from '@/server/auth';
import { json, queryPeriodId, route } from '@/server/http';
import { listNullifiers } from '@/server/panitia';

export const GET = route((req) => {
  requireRole(req, 'panitia');
  const data = listNullifiers(queryPeriodId(req));
  return json({ rows: data });
});
