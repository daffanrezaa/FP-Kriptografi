import { requireRole } from '@/server/auth';
import { json, queryPeriodId, route } from '@/server/http';
import { listEvaluations } from '@/server/panitia';

export const GET = route((req) => {
  requireRole(req, 'panitia');
  const data = listEvaluations(queryPeriodId(req));
  return json({ rows: data });
});
