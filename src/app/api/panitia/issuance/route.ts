import { requireRole } from '@/server/auth';
import { json, queryPeriodId, route } from '@/server/http';
import { listIssuance } from '@/server/panitia';

export const GET = route((req) => {
  requireRole(req, 'panitia');
  const data = listIssuance(queryPeriodId(req));
  return json({ rows: data });
});
