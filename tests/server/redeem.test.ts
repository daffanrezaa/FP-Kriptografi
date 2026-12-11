import { beforeEach, expect, test } from 'vitest';
import { getDb, openTestDb } from '@/server/db';
import { listEvaluations, listIssuance, listNullifiers, getSummary } from '@/server/panitia';
import { redeem } from '@/server/redeem';
import { seed } from '@/server/seed';
import { getLabKey, issueToken, items, realKey } from '../helpers/server';

const count = (t: string) => (getDb().prepare(`select count(*) n from ${t}`).get() as { n: number }).n;

beforeEach(() => {
  openTestDb();
  seed({ demo: false });
});

test('redeem valid token -> evaluation stored without user id; receivedOn is YYYY-MM-DD', () => {
  const key = realKey();
  const token = issueToken(key, '5025261001');
  const r = redeem({ periodId: key.periodId, tokenB64: token, items: items(key.periodId) });
  expect(r.receivedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(r.nullifier).toMatch(/^[0-9a-f]{64}$/);
  const cols = (getDb().prepare('PRAGMA table_info(evaluation)').all() as { name: string }[]).map((c) => c.name);
  expect(cols).toEqual(['id', 'period_id', 'nullifier', 'token_b64', 'received_on']);
  expect(count('evaluation_item')).toBe(3);
});

test('redeem same token twice -> 409 TOKEN_SPENT and evaluation count unchanged (rollback)', () => {
  const key = realKey();
  const token = issueToken(key, '5025261001');
  redeem({ periodId: key.periodId, tokenB64: token, items: items(key.periodId) });
  expect(() => redeem({ periodId: key.periodId, tokenB64: token, items: items(key.periodId, 1) })).toThrowError(
    expect.objectContaining({ status: 409, code: 'TOKEN_SPENT' }),
  );
  expect(count('evaluation')).toBe(1);
  expect(count('evaluation_item')).toBe(3);
  expect(count('nullifier')).toBe(1);
});

test('LAB token redeemed to real period -> 403 INVALID_SIGNATURE (and vice versa)', () => {
  const real = realKey();
  const lab = getLabKey();
  const labToken = issueToken(lab, null);
  const realToken = issueToken(real, '5025261001');
  expect(() => redeem({ periodId: real.periodId, tokenB64: labToken, items: items(real.periodId) })).toThrowError(
    expect.objectContaining({ status: 403, code: 'INVALID_SIGNATURE' }),
  );
  expect(() => redeem({ periodId: lab.periodId, tokenB64: realToken, items: items(lab.periodId) })).toThrowError(
    expect.objectContaining({ status: 403, code: 'INVALID_SIGNATURE' }),
  );
  expect(count('nullifier')).toBe(0);
  // and each is still good where it belongs
  redeem({ periodId: lab.periodId, tokenB64: labToken, items: items(lab.periodId) });
  redeem({ periodId: real.periodId, tokenB64: realToken, items: items(real.periodId) });
});

test('forged signature on the right curve -> 403; malformed encodings -> 422', () => {
  const key = realKey();
  const token = issueToken(key, '5025261001');
  const flipped = token.slice(0, 10) + (token[10] === 'A' ? 'B' : 'A') + token.slice(11);
  expect(() => redeem({ periodId: key.periodId, tokenB64: flipped, items: items(key.periodId) })).toThrowError(expect.objectContaining({ status: 403 }));
  for (const bad of ['!!!', 'abc', '']) {
    expect(() => redeem({ periodId: key.periodId, tokenB64: bad, items: items(key.periodId) })).toThrowError(
      expect.objectContaining({ status: 422, code: 'INVALID_TOKEN_ENCODING' }),
    );
  }
  expect(() => redeem({ periodId: 999, tokenB64: token, items: [] })).toThrowError(expect.objectContaining({ status: 404, code: 'PERIOD_NOT_FOUND' }));
});

test('invalid scores, offering of another period, empty/duplicate items -> 422 INVALID_EVALUATION; nullifier NOT inserted', () => {
  const key = realKey();
  const token = issueToken(key, '5025261001');
  const ok = items(key.periodId);
  const labOffering = (getDb().prepare("select o.id from offering o join period p on p.id = o.period_id where p.kind = 'lab'").get() as { id: number }).id;
  const bad: unknown[] = [
    [{ ...ok[0], scores: [0, 3, 3, 3, 3] }],
    [{ ...ok[0], scores: [6, 3, 3, 3, 3] }],
    [{ ...ok[0], scores: [3, 3, 3, 3] }],
    [{ ...ok[0], scores: [3, 3, 3, 3.5, 3] }],
    [{ ...ok[0], comment: 'x'.repeat(501) }],
    [{ ...ok[0], offeringId: labOffering }],
    [{ ...ok[0], offeringId: '1' }],
    [ok[0], ok[0]],
    [],
    'nope',
  ];
  for (const b of bad) {
    expect(() => redeem({ periodId: key.periodId, tokenB64: token, items: b as never })).toThrowError(
      expect.objectContaining({ status: 422, code: 'INVALID_EVALUATION' }),
    );
  }
  expect(count('nullifier')).toBe(0);
  redeem({ periodId: key.periodId, tokenB64: token, items: ok }); // token was not burned by the failures
});

test('evaluation ids are random (not sequential) and decoupled from issuance order', () => {
  const key = realKey();
  const ids = ['5025261001', '5025261002', '5025261003'].map((nrp) =>
    redeem({ periodId: key.periodId, tokenB64: issueToken(key, nrp), items: items(key.periodId) }).evaluationId,
  );
  expect(new Set(ids).size).toBe(3);
  for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(listEvaluations(key.periodId).map((e) => e.id)).toEqual([...ids].sort());
});

test('listEvaluations rows contain no nrp/name keys', () => {
  const key = realKey();
  redeem({ periodId: key.periodId, tokenB64: issueToken(key, '5025261001'), items: items(key.periodId) });
  const [row] = listEvaluations(key.periodId);
  expect(Object.keys(row!).sort()).toEqual(['id', 'items', 'receivedOn', 'token']);
  expect(Object.keys(row!.items[0]!).sort()).toEqual(['comment', 'offeringId', 'scores']);
  expect(JSON.stringify(listEvaluations(key.periodId))).not.toMatch(/5025261001|Aisyah/);
  expect(listNullifiers(key.periodId)).toHaveLength(1);
});

test('panitia views: summary aggregates, issuance shows NRP but never k', () => {
  const key = realKey();
  redeem({ periodId: key.periodId, tokenB64: issueToken(key, '5025261001'), items: items(key.periodId, 5) });
  redeem({ periodId: key.periodId, tokenB64: issueToken(key, '5025261002'), items: items(key.periodId, 3) });
  const sum = getSummary(key.periodId);
  expect(sum).toMatchObject({ issued: 2, pending: 0, openSessions: 0, evaluations: 2, nullifiers: 2 });
  expect(sum.aggregates).toHaveLength(3);
  expect(sum.aggregates[0]).toMatchObject({ count: 2, avg: [4, 4, 4, 4, 4] });
  const rows = listIssuance(key.periodId);
  expect(rows.map((r) => r.nrp)).toEqual(['5025261001', '5025261002']);
  expect(rows[0]).toMatchObject({ status: 'signed' });
  expect(Object.keys(rows[0]!)).not.toContain('k');
  expect(() => getSummary(999)).toThrowError(expect.objectContaining({ status: 404 }));
});

test('seed --demo produces 5 evaluations and 6 issued students (idempotent)', () => {
  seed({ demo: true });
  seed({ demo: true });
  const key = realKey();
  expect(getSummary(key.periodId)).toMatchObject({ issued: 6, pending: 0, evaluations: 5, nullifiers: 5 });
});
