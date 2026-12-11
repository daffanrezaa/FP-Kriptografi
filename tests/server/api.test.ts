import { beforeEach, expect, test } from 'vitest';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as sessionPost } from '@/app/api/token/session/route';
import { POST as evalPost } from '@/app/api/evaluations/route';
import { GET as summaryGet } from '@/app/api/panitia/summary/route';
import { ApiClientError, createApiClient } from '@/lib/api/client';
import type { PeriodDto } from '@/lib/api/types';
import { OracleBlocked } from '@/lib/attacks/oracle';
import { encodeToken } from '@/lib/blind/token';
import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';
import { getCurve } from '@/lib/ecc/curves';
import { pointFromHex, scalarFromHex, scalarHex } from '@/lib/ecc/encoding';
import { openTestDb } from '@/server/db';
import { seed } from '@/server/seed';
import { handlerFetch } from '../helpers/handlerFetch';

beforeEach(() => {
  openTestDb();
  seed({ demo: false });
});

const post = (path: string, body: unknown, cookie?: string) =>
  new Request(`http://x${path}`, { method: 'POST', body: JSON.stringify(body), headers: cookie ? { cookie } : {} });

async function loginCookie(username = '5025261007', password = 'edom-demo') {
  const res = await loginPost(post('/api/auth/login', { username, password }));
  expect(res.status).toBe(200);
  return res.headers.get('set-cookie')!.split(';')[0]!;
}

/** Student runs the whole client side with the typed client; returns a wire token. */
async function issueOverHttp(api: ReturnType<typeof createApiClient>, period: PeriodDto) {
  const curve = getCurve(period.curve);
  const X = pointFromHex(curve, period.X);
  const sess = await api.openTokenSession(period.id);
  const st = userBlind(curve, X, pointFromHex(curve, sess.R), newMessage());
  const { s } = await api.signToken(sess.sessionId, scalarHex(curve, st.c));
  return encodeToken(curve, userUnblind(curve, X, st, scalarFromHex(curve, s)));
}

const items = (p: PeriodDto) => p.offerings.map((o) => ({ offeringId: o.id, scores: [5, 4, 3, 4, 5] as [number, number, number, number, number], comment: 'bagus' }));

test('happy path over HTTP: login -> session -> sign -> evaluations 201; replay 409; wrong period 403', async () => {
  const api = createApiClient({ fetch: handlerFetch() });
  const { user } = await api.login('5025261007', 'edom-demo');
  expect(user).toEqual({ username: '5025261007', name: 'Gita Maharani', role: 'mahasiswa' });
  const { periods } = await api.periods();
  const real = periods.find((p) => p.kind === 'real')!;
  const lab = periods.find((p) => p.kind === 'lab')!;
  expect([real.curve, lab.curve]).toEqual(['p256', 'toy']);
  expect(real.serialize).toBe(true);

  const token = await issueOverHttp(api, real);
  await api.logout();
  await expect(api.me()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });

  const ok = await api.submitEvaluation({ periodId: real.id, token, items: items(real) });
  expect(ok.nullifier).toMatch(/^[0-9a-f]{64}$/);
  await expect(api.submitEvaluation({ periodId: real.id, token, items: items(real) })).rejects.toMatchObject({ status: 409, code: 'TOKEN_SPENT' });
  // the same token sent to the LAB period (different curve and key) is rejected as a bad signature
  await expect(api.submitEvaluation({ periodId: lab.id, token, items: items(lab) })).rejects.toMatchObject({ status: 403, code: 'INVALID_SIGNATURE' });
});

test('LAB token to real period -> 403 over HTTP; second issuance for the same NRP -> 409 ALREADY_ISSUED', async () => {
  const api = createApiClient({ fetch: handlerFetch() });
  await api.login('5025261008', 'edom-demo');
  const { periods } = await api.periods();
  const real = periods.find((p) => p.kind === 'real')!;
  const lab = periods.find((p) => p.kind === 'lab')!;
  const labSess = await api.openLabSession();
  const curve = getCurve('toy');
  const st = userBlind(curve, pointFromHex(curve, lab.X), pointFromHex(curve, labSess.R), newMessage());
  const labToken = encodeToken(curve, userUnblind(curve, pointFromHex(curve, lab.X), st, scalarFromHex(curve, (await api.signLab(labSess.sessionId, scalarHex(curve, st.c))).s)));
  await expect(api.submitEvaluation({ periodId: real.id, token: labToken, items: items(real) })).rejects.toMatchObject({ status: 403, code: 'INVALID_SIGNATURE' });
  await expect(api.submitEvaluation({ periodId: lab.id, token: labToken, items: items(lab) })).resolves.toMatchObject({ receivedOn: expect.any(String) });

  await issueOverHttp(api, real);
  await expect(api.openTokenSession(real.id)).rejects.toMatchObject({ status: 409, code: 'ALREADY_ISSUED' });
  await expect(api.openTokenSession(lab.id)).rejects.toMatchObject({ status: 422, code: 'WRONG_PERIOD_KIND' });
  await expect(api.openTokenSession(9999)).rejects.toMatchObject({ status: 404, code: 'PERIOD_NOT_FOUND' });
});

test('two concurrent POST /api/token/session for the same NRP -> exactly one 201, the other 409 with Retry-After', async () => {
  const cookie = await loginCookie();
  const api = createApiClient({ fetch: handlerFetch() });
  const periodId = (await api.periods()).periods.find((p) => p.kind === 'real')!.id;
  const res = await Promise.all([sessionPost(post('/api/token/session', { periodId }, cookie)), sessionPost(post('/api/token/session', { periodId }, cookie))]);
  expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  const busy = res.find((r) => r.status === 409)!;
  expect(busy.headers.get('retry-after')).toMatch(/^\d+$/);
  expect((await busy.json()).error.code).toBe('SESSION_BUSY');
});

test('POST /api/evaluations ignores cookies (works with none, and a stale/bogus one changes nothing)', async () => {
  const api = createApiClient({ fetch: handlerFetch() });
  await api.login('5025261009', 'edom-demo');
  const real = (await api.periods()).periods.find((p) => p.kind === 'real')!;
  const token = await issueOverHttp(api, real);
  const res = await evalPost(post('/api/evaluations', { periodId: real.id, token, items: items(real) }, 'edom_sid=bogus'));
  expect(res.status).toBe(201);
  const noCookie = await evalPost(post('/api/evaluations', { periodId: real.id, token, items: items(real) }));
  expect(noCookie.status).toBe(409);
  // and the client never sends credentials for it
  const spy: RequestInit[] = [];
  await createApiClient({ fetch: (async (_u: RequestInfo | URL, init?: RequestInit) => (spy.push(init!), new Response('{}', { status: 201 }))) as typeof fetch })
    .submitEvaluation({ periodId: real.id, token, items: items(real) });
  expect(spy[0]?.credentials).toBe('omit');
});

test('malformed hex c -> 422 INVALID_SCALAR; malformed token -> 422 INVALID_TOKEN_ENCODING; bad JSON -> 400', async () => {
  const cookie = await loginCookie();
  const api = createApiClient({ fetch: handlerFetch() });
  await api.login('5025261007', 'edom-demo');
  const real = (await api.periods()).periods.find((p) => p.kind === 'real')!;
  const sess = await api.openTokenSession(real.id);
  for (const c of ['not-hex', 'abcd', '00'.repeat(32), 'ff'.repeat(32)]) {
    await expect(api.signToken(sess.sessionId, c)).rejects.toMatchObject({ status: 422, code: 'INVALID_SCALAR' });
  }
  await expect(api.signToken('missing', '00')).rejects.toMatchObject({ status: 404, code: 'SESSION_NOT_FOUND' });
  for (const token of ['!!!', 'abc']) {
    await expect(api.submitEvaluation({ periodId: real.id, token, items: items(real) })).rejects.toMatchObject({ status: 422, code: 'INVALID_TOKEN_ENCODING' });
  }
  const bad = await loginPost(new Request('http://x/api/auth/login', { method: 'POST', body: '{', headers: { cookie } }));
  expect(bad.status).toBe(400);
  const missing = await loginPost(post('/api/auth/login', { username: 'x' }));
  expect(missing.status).toBe(400);
});

test('sign with another user session cookie -> 403 SESSION_NOT_OWNED; unauthenticated -> 401', async () => {
  const a = createApiClient({ fetch: handlerFetch() });
  const b = createApiClient({ fetch: handlerFetch() });
  await a.login('5025261001', 'edom-demo');
  await b.login('5025261002', 'edom-demo');
  const real = (await a.periods()).periods.find((p) => p.kind === 'real')!;
  const sess = await a.openTokenSession(real.id);
  await expect(b.signToken(sess.sessionId, '00'.repeat(31) + '05')).rejects.toMatchObject({ status: 403, code: 'SESSION_NOT_OWNED' });
  await expect(createApiClient({ fetch: handlerFetch() }).openTokenSession(real.id)).rejects.toMatchObject({ status: 401 });
});

test('panitia endpoints: 401 without cookie, 403 for mahasiswa, 200 for panitia; evaluations carry no NRP', async () => {
  const student = createApiClient({ fetch: handlerFetch() });
  const staff = createApiClient({ fetch: handlerFetch() });
  await student.login('5025261003', 'edom-demo');
  await staff.login('panitia', 'panitia-demo');
  const real = (await student.periods()).periods.find((p) => p.kind === 'real')!;
  expect((await summaryGet(new Request(`http://x/api/panitia/summary?periodId=${real.id}`))).status).toBe(401);
  await expect(student.panitiaSummary(real.id)).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  const token = await issueOverHttp(student, real);
  await student.submitEvaluation({ periodId: real.id, token, items: items(real) });
  expect(await staff.panitiaSummary(real.id)).toMatchObject({ issued: 1, evaluations: 1, nullifiers: 1 });
  expect((await staff.panitiaIssuance(real.id)).rows[0]).toMatchObject({ nrp: '5025261003', status: 'signed' });
  const evals = await staff.panitiaEvaluations(real.id);
  expect(JSON.stringify(evals)).not.toMatch(/5025261003|nrp|"name"/);
  expect((await staff.panitiaNullifiers(real.id)).rows).toHaveLength(1);
  await expect(staff.panitiaSummary(NaN)).rejects.toMatchObject({ status: 400 });
});

test('lab endpoints never return k (or any secret) and need no login', async () => {
  const api = createApiClient({ fetch: handlerFetch() });
  const seen: string[] = [];
  const f = handlerFetch();
  const spying = createApiClient({ fetch: (async (...a: Parameters<typeof fetch>) => { const r = await f(...a); seen.push(await r.clone().text()); return r; }) as typeof fetch });
  const cfg = await spying.labConfig();
  expect(cfg).toMatchObject({ serialize: true });
  const s = await spying.openLabSession();
  await spying.signLab(s.sessionId, '01');
  await spying.setLabSerialize(false);
  await spying.resetLab();
  for (const body of seen) {
    const keys = Object.keys(JSON.parse(body || '{}'));
    expect(keys).not.toContain('k');
    expect(keys).not.toContain('k_hex');
    expect(body).not.toMatch(/secret/);
  }
  expect(await api.labConfig()).toMatchObject({ serialize: true, signedCount: 0 });
  await expect(spying.setLabSerialize('yes' as unknown as boolean)).rejects.toMatchObject({ status: 400 });
});

test('labOracle: serialize=1 -> second open throws OracleBlocked; serialize=0 -> concurrent sessions open', async () => {
  const api = createApiClient({ fetch: handlerFetch() });
  const oracle = api.labOracle();
  await oracle.open();
  await expect(oracle.open()).rejects.toBeInstanceOf(OracleBlocked);
  await api.setLabSerialize(false);
  const a = await oracle.open();
  const b = await oracle.open();
  expect(a.sessionId).not.toBe(b.sessionId);
  expect(typeof (await oracle.respond(a.sessionId, 5n))).toBe('bigint');
});

test('error body shape is { error: { code, message } } and client surfaces Retry-After', async () => {
  const res = await loginPost(post('/api/auth/login', { username: 'nobody', password: 'x' }));
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: { code: 'INVALID_CREDENTIALS', message: expect.any(String) } });
  const api = createApiClient({ fetch: handlerFetch() });
  await api.openLabSession();
  const err = await api.openLabSession().catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ApiClientError);
  expect(err).toMatchObject({ code: 'SESSION_BUSY', retryAfter: expect.any(Number) });
});
