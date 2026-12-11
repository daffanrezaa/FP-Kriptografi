import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { toBase64Url } from '../lib/ecc/encoding';
import { getDb } from './db';
import { ApiError } from './http';

export type Role = 'mahasiswa' | 'panitia';
export interface SessionUser {
  id: number;
  username: string;
  name: string;
  role: Role;
}

export const SESSION_COOKIE = 'edom_sid';
export const AUTH_TTL_MS = 8 * 3600_000;

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(pw, salt, 32).toString('hex')}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

let dummyHash: string | undefined;

/** Wrong user or wrong password: same error, and scrypt runs either way (no username oracle by timing). */
export function login(username: string, password: string, now = Date.now()): { sid: string; user: SessionUser } {
  const db = getDb();
  const row = db
    .prepare('SELECT id, username, name, role, password_hash FROM app_user WHERE username = ?')
    .get(username) as (SessionUser & { password_hash: string }) | undefined;
  dummyHash ??= hashPassword('dummy');
  const ok = verifyPassword(password, row?.password_hash ?? dummyHash);
  if (!row || !ok) throw new ApiError(401, 'INVALID_CREDENTIALS', 'NRP atau sandi salah');
  db.prepare('DELETE FROM auth_session WHERE expires_at < ?').run(now);
  const sid = toBase64Url(randomBytes(32));
  db.prepare('INSERT INTO auth_session (id, user_id, expires_at) VALUES (?, ?, ?)').run(sid, row.id, now + AUTH_TTL_MS);
  return { sid, user: { id: row.id, username: row.username, name: row.name, role: row.role } };
}

export function logout(sid: string): void {
  getDb().prepare('DELETE FROM auth_session WHERE id = ?').run(sid);
}

export function sidFromRequest(req: Request): string | null {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return rest.join('=') || null;
  }
  return null;
}

export function currentUser(req: Request, now = Date.now()): SessionUser | null {
  const sid = sidFromRequest(req);
  if (!sid) return null;
  const row = getDb()
    .prepare(
      `SELECT u.id, u.username, u.name, u.role FROM auth_session s JOIN app_user u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
    )
    .get(sid, now) as SessionUser | undefined;
  return row ?? null;
}

export function requireRole(req: Request, role: Role): SessionUser {
  const user = currentUser(req);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Login diperlukan');
  if (user.role !== role) throw new ApiError(403, 'FORBIDDEN', 'Peran tidak diizinkan');
  return user;
}

function cookie(value: string, maxAgeSeconds: number): string {
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}
export const sessionCookie = (sid: string): string => cookie(sid, AUTH_TTL_MS / 1000);
export const clearedCookie = (): string => cookie('', 0);
