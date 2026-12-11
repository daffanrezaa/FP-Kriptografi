import { requireRole } from '@/server/auth';
import { json, queryPeriodId, route } from '@/server/http';
import { getSummary } from '@/server/panitia';

export const GET = route((req) => {
  requireRole(req, 'panitia');
  const data = getSummary(queryPeriodId(req));
  return json(data);
});
