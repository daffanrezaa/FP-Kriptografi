import type { LoginRes } from '@/lib/api/types';
import { login, sessionCookie } from '@/server/auth';
import { json, readBody, reqString, route } from '@/server/http';

export const POST = route(async (req) => {
  const body = await readBody(req);
  const { sid, user } = login(reqString(body, 'username'), reqString(body, 'password'));
  const res: LoginRes = { user: { username: user.username, name: user.name, role: user.role } };
  return json(res, 200, { 'Set-Cookie': sessionCookie(sid) });
});
