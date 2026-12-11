import { clearedCookie, logout, sidFromRequest } from '@/server/auth';
import { noContent, route } from '@/server/http';

export const POST = route((req) => {
  const sid = sidFromRequest(req);
  if (sid) logout(sid);
  return noContent({ 'Set-Cookie': clearedCookie() });
});
