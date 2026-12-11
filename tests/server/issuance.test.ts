import { beforeEach, expect, test } from 'vitest';
import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';
import { verifyToken } from '@/lib/blind/verify';
import { pointHex, scalarFromHex } from '@/lib/ecc/encoding';
import { getDb, openTestDb } from '@/server/db';
import { openSession, signSession, signSessionHex, SESSION_TTL_MS } from '@/server/issuance';
import { getKeyForPeriod, getLabKey } from '@/server/keys';
import { seed } from '@/server/seed';

let real: ReturnType<typeof getKeyForPeriod>;
let uid: (nrp: string) => number;

beforeEach(() => {
  openTestDb();
  seed({ demo: false });
  const db = getDb();
  uid = (nrp) => (db.prepare('SELECT id FROM app_user WHERE username = ?').get(nrp) as { id: number }).id;
  real = getKeyForPeriod((db.prepare("SELECT id FROM period WHERE kind = 'real'").get() as { id: number }).id);
});

const u1 = () => uid('5025261001');
const u2 = () => uid('5025261002');
const busy = { status: 409, code: 'SESSION_BUSY' };

test('seed creates a P-256 key for the real period and a TOY key for LAB (idempotent)', () => {
  seed({ demo: false });
  expect(real.curve.id).toBe('p256');
  expect(getLabKey().curve.id).toBe('toy');
  expect(getDb().prepare('select count(*) n from signing_key').get()).toEqual({ n: 2 });
});

test('second open while one is open -> 409 SESSION_BUSY with Retry-After', () => {
  openSession({ key: real, userId: u1(), now: 0 });
  try {
    openSession({ key: real, userId: u2(), now: 10_000 });
    expect.unreachable();
  } catch (e) {
    expect(e).toMatchObject({ ...busy, headers: { 'Retry-After': '20' } });
  }
});

test('two students racing: exactly one succeeds, the other can retry after the first signs', () => {
  const results = [u1(), u2()].map((userId) => {
    try { return openSession({ key: real, userId, now: 0 }); } catch (e) { return e; }
  });
  expect(results.filter((r) => 'sessionId' in (r as object))).toHaveLength(1);
  expect(results.filter((r) => (r as { code?: string }).code === 'SESSION_BUSY')).toHaveLength(1);
  const winner = results.findIndex((r) => 'sessionId' in (r as object));
  const [wid, lid] = winner === 0 ? [u1(), u2()] : [u2(), u1()];
  signSession({ sessionId: (results[winner] as { sessionId: string }).sessionId, userId: wid, c: 5n, now: 1 });
  expect(openSession({ key: real, userId: lid, now: 2 }).sessionId).toBeTruthy();
});

test('after TTL expiry a new session can be opened and the old k is wiped', () => {
  const a = openSession({ key: real, userId: u1(), now: 0 });
  expect(() => openSession({ key: real, userId: u2(), now: SESSION_TTL_MS })).toThrowError(expect.objectContaining(busy));
  const b = openSession({ key: real, userId: u2(), now: SESSION_TTL_MS + 1 });
  expect(b.sessionId).not.toBe(a.sessionId);
  expect(getDb().prepare('select status, k_hex from signing_session where id = ?').get(a.sessionId)).toEqual({ status: 'expired', k_hex: null });
  expect(() => signSession({ sessionId: a.sessionId, userId: u1(), c: 5n, now: SESSION_TTL_MS + 2 })).toThrowError(
    expect.objectContaining({ status: 410, code: 'SESSION_EXPIRED' }),
  );
});

test('signing an open-but-late session answers 410 and erases k', () => {
  const a = openSession({ key: real, userId: u1(), now: 0 });
  expect(() => signSession({ sessionId: a.sessionId, userId: u1(), c: 5n, now: SESSION_TTL_MS + 1 })).toThrowError(
    expect.objectContaining({ status: 410 }),
  );
  expect(getDb().prepare('select status, k_hex from signing_session where id = ?').get(a.sessionId)).toEqual({ status: 'expired', k_hex: null });
});

test('k_hex is NULL after sign and every session R is unique', () => {
  const key = getLabKey();
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const s = openSession({ key, userId: null, now: i });
    seen.add(pointHex(key.curve, s.R));
    expect(getDb().prepare('select k_hex from signing_session where id = ?').get(s.sessionId)).not.toEqual({ k_hex: null });
    signSession({ sessionId: s.sessionId, userId: null, c: 7n, now: i });
    expect(getDb().prepare('select k_hex, status from signing_session where id = ?').get(s.sessionId)).toEqual({ k_hex: null, status: 'signed' });
  }
  expect(seen.size).toBeGreaterThan(15); // TOY has only 102 nonces; birthday collisions are fine, constant R is not
});

test('same NRP second issuance -> 409 ALREADY_ISSUED; re-open after expiry while pending is allowed', () => {
  const a = openSession({ key: real, userId: u1(), now: 0 });
  const b = openSession({ key: real, userId: u1(), now: SESSION_TTL_MS + 1 });
  expect(b.sessionId).not.toBe(a.sessionId);
  signSession({ sessionId: b.sessionId, userId: u1(), c: 9n, now: SESSION_TTL_MS + 2 });
  expect(() => openSession({ key: real, userId: u1(), now: SESSION_TTL_MS + 3 })).toThrowError(
    expect.objectContaining({ status: 409, code: 'ALREADY_ISSUED' }),
  );
});

test('sign by other user -> 403 SESSION_NOT_OWNED; sign twice -> 409 SESSION_CLOSED; unknown -> 404', () => {
  const a = openSession({ key: real, userId: u1(), now: 0 });
  expect(() => signSession({ sessionId: a.sessionId, userId: u2(), c: 5n, now: 1 })).toThrowError(expect.objectContaining({ status: 403, code: 'SESSION_NOT_OWNED' }));
  expect(() => signSession({ sessionId: a.sessionId, userId: null, c: 5n, now: 1 })).toThrowError(expect.objectContaining({ status: 403 }));
  signSession({ sessionId: a.sessionId, userId: u1(), c: 5n, now: 1 });
  expect(() => signSession({ sessionId: a.sessionId, userId: u1(), c: 6n, now: 2 })).toThrowError(expect.objectContaining({ status: 409, code: 'SESSION_CLOSED' }));
  expect(() => signSession({ sessionId: 'nope', userId: u1(), c: 6n })).toThrowError(expect.objectContaining({ status: 404, code: 'SESSION_NOT_FOUND' }));
});

test('invalid challenge (0, >= n, bad hex) -> 422 INVALID_SCALAR and the session stays usable', () => {
  const a = openSession({ key: real, userId: u1(), now: 0 });
  expect(() => signSession({ sessionId: a.sessionId, userId: u1(), c: 0n, now: 1 })).toThrowError(expect.objectContaining({ status: 422, code: 'INVALID_SCALAR' }));
  for (const bad of ['zz', 'ab', 'f'.repeat(64)]) {
    expect(() => signSessionHex({ sessionId: a.sessionId, userId: u1(), cHex: bad, now: 1 })).toThrowError(expect.objectContaining({ status: 422, code: 'INVALID_SCALAR' }));
  }
  expect(getDb().prepare('select status from signing_session where id = ?').get(a.sessionId)).toEqual({ status: 'open' });
});

test('real period key cannot be serialize=0 even if the DB row is tampered', () => {
  getDb().prepare("UPDATE signing_key SET serialize = 0 WHERE id = ?").run(real.id);
  const tampered = getKeyForPeriod(real.periodId);
  expect(tampered.serialize).toBe(false);
  openSession({ key: tampered, userId: u1(), now: 0 });
  expect(() => openSession({ key: tampered, userId: u2(), now: 1 })).toThrowError(expect.objectContaining(busy));
});

test('lab: sessions are anonymous; serialize=0 allows concurrent sessions', () => {
  const lab = getLabKey();
  expect(() => openSession({ key: lab, userId: u1(), now: 0 })).toThrowError(expect.objectContaining({ status: 400 }));
  getDb().prepare('UPDATE signing_key SET serialize = 0 WHERE id = ?').run(lab.id);
  const open = getLabKey();
  for (let i = 0; i < 7; i++) openSession({ key: open, userId: null, now: 0 });
  expect(getDb().prepare("select count(*) n from signing_session where status = 'open'").get()).toEqual({ n: 7 });
});

test.each(['real', 'lab'] as const)('issued s completes a valid token with userBlind/userUnblind (%s)', (kind) => {
  const key = kind === 'real' ? real : getLabKey();
  const userId = kind === 'real' ? u1() : null;
  const sess = openSession({ key, userId, now: 0 });
  const st = userBlind(key.curve, key.X, sess.R, newMessage());
  const s = signSession({ sessionId: sess.sessionId, userId, c: st.c, now: 1 });
  expect(s).toBe(scalarFromHex(key.curve, (getDb().prepare('select s_hex from signing_session where id = ?').get(sess.sessionId) as { s_hex: string }).s_hex));
  expect(verifyToken(key.curve, key.X, userUnblind(key.curve, key.X, st, s)).ok).toBe(true);
});
