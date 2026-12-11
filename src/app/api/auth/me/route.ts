import type { MeRes } from '@/lib/api/types';
import { currentUser } from '@/server/auth';
import { enrollmentsOf } from '@/server/catalog';
import { json, route, ApiError } from '@/server/http';

export const GET = route((req) => {
  const user = currentUser(req);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Login diperlukan');
  const res: MeRes = { user: { username: user.username, name: user.name, role: user.role }, enrollments: enrollmentsOf(user.id) };
  return json(res);
});
