import { beforeEach, expect, test } from 'vitest';
import { clearedCookie, currentUser, hashPassword, login, requireRole, sessionCookie, verifyPassword } from '@/server/auth';
import { getDb, openTestDb } from '@/server/db';
import { ApiError, readBody, route } from '@/server/http';
import { CryptoError } from '@/lib/errors';
import { seed } from '@/server/seed';

beforeEach(() => {
  openTestDb();
});

const withSid = (sid: string) => new Request('http://x/api', { headers: { cookie: `edom_sid=${sid}` } });

test('scrypt hash verifies and rejects wrong password', () => {
  const h = hashPassword('edom-demo');
  expect(h.startsWith('scrypt$')).toBe(true);
  expect(verifyPassword('edom-demo', h)).toBe(true);
  expect(verifyPassword('x', h)).toBe(false);
  expect(verifyPassword('x', 'garbage')).toBe(false);
});

test('seed is idempotent and creates 12 students, 1 panitia, 2 periods', () => {
  seed({ demo: false });
  seed({ demo: false });
  const db = getDb();
  expect(db.prepare("select count(*) n from app_user where role='mahasiswa'").get()).toEqual({ n: 12 });
  expect(db.prepare("select count(*) n from app_user where role='panitia'").get()).toEqual({ n: 1 });
  expect(db.prepare('select count(*) n from period').get()).toEqual({ n: 2 });
  expect(db.prepare('select count(*) n from enrollment').get()).toEqual({ n: 36 });
});

test('login wrong password or unknown user -> ApiError 401 INVALID_CREDENTIALS', () => {
  seed({ demo: false });
  for (const [u, p] of [['5025261007', 'nope'], ['nobody', 'edom-demo']] as const) {
    expect(() => login(u, p)).toThrowError(expect.objectContaining({ status: 401, code: 'INVALID_CREDENTIALS' }));
  }
});

test('login creates a session that currentUser resolves until it expires', () => {
  seed({ demo: false });
  const { sid, user } = login('5025261007', 'edom-demo', 1_000);
  expect(user).toMatchObject({ username: '5025261007', role: 'mahasiswa' });
  expect(currentUser(withSid(sid), 2_000)?.username).toBe('5025261007');
  expect(currentUser(withSid(sid), 1_000 + 9 * 3600_000)).toBeNull();
  expect(currentUser(withSid('bogus'))).toBeNull();
});

test('requireRole: no cookie 401, mahasiswa on panitia 403, panitia ok', () => {
  seed({ demo: false });
  expect(() => requireRole(new Request('http://x/'), 'panitia')).toThrowError(expect.objectContaining({ status: 401 }));
  const student = login('5025261007', 'edom-demo').sid;
  expect(() => requireRole(withSid(student), 'panitia')).toThrowError(expect.objectContaining({ status: 403 }));
  const panitia = login('panitia', 'panitia-demo').sid;
  expect(requireRole(withSid(panitia), 'panitia').role).toBe('panitia');
});

test('cookie attributes: HttpOnly, SameSite=Lax; Secure only with COOKIE_SECURE=1', () => {
  expect(sessionCookie('abc')).toMatch(/^edom_sid=abc; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+$/);
  process.env.COOKIE_SECURE = '1';
  expect(sessionCookie('abc')).toContain('; Secure');
  expect(clearedCookie()).toContain('Max-Age=0');
  delete process.env.COOKIE_SECURE;
});

test('route() maps CryptoError to 422, ApiError to its status, unknown to 500 without details', async () => {
  const err = (e: unknown) => route(() => { throw e; })(new Request('http://x/'));
  let r = await err(new CryptoError('NOT_ON_CURVE'));
  expect(r.status).toBe(422);
  expect(await r.json()).toEqual({ error: { code: 'NOT_ON_CURVE', message: 'NOT_ON_CURVE' } });
  r = await err(new ApiError(409, 'TOKEN_SPENT', 'x', { 'Retry-After': '3' }));
  expect(r.status).toBe(409);
  expect(r.headers.get('retry-after')).toBe('3');
  r = await err(new Error('secret db path'));
  expect(r.status).toBe(500);
  expect(JSON.stringify(await r.json())).not.toContain('secret');
});

test('readBody: empty -> {}, invalid JSON / array -> 400 BAD_REQUEST', async () => {
  const mk = (body: string) => new Request('http://x/', { method: 'POST', body });
  expect(await readBody(mk(''))).toEqual({});
  expect(await readBody(mk('{"a":1}'))).toEqual({ a: 1 });
  await expect(readBody(mk('{'))).rejects.toMatchObject({ status: 400, code: 'BAD_REQUEST' });
  await expect(readBody(mk('[]'))).rejects.toMatchObject({ status: 400 });
});
