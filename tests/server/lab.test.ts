import { beforeEach, expect, test } from 'vitest';
import { getDb, openTestDb } from '@/server/db';
import { openSession } from '@/server/issuance';
import { getLabConfig, resetLab, setLabSerialize } from '@/server/lab';
import { redeem } from '@/server/redeem';
import { seed } from '@/server/seed';
import { getKeyForPeriod } from '@/server/keys';
import { getLabKey, issueToken, items, realKey } from '../helpers/server';

beforeEach(() => {
  openTestDb();
  seed({ demo: false });
});

test('getLabConfig exposes the TOY public key and counters, never a secret', () => {
  const cfg = getLabConfig();
  expect(cfg).toMatchObject({ serialize: true, openSessions: 0, signedCount: 0 });
  expect(cfg.X).toMatch(/^0[23][0-9a-f]{2}$/); // TOY: 1 + fieldBytes(1) bytes
  expect(JSON.stringify(cfg)).not.toMatch(/"k"|secret/);
});

test('setLabSerialize(false) only affects LAB key; real key stays serialized', () => {
  expect(setLabSerialize(false).serialize).toBe(false);
  const lab = getLabKey();
  for (let i = 0; i < 3; i++) openSession({ key: lab, userId: null });
  expect(getLabConfig().openSessions).toBe(3);
  expect(getDb().prepare("select count(*) n from signing_key where serialize = 0").get()).toEqual({ n: 1 });
  expect(getKeyForPeriod(realKey().periodId).serialize).toBe(true);
  expect(setLabSerialize(true).serialize).toBe(true);
  expect(() => openSession({ key: getLabKey(), userId: null })).toThrowError(expect.objectContaining({ code: 'SESSION_BUSY' }));
});

test('resetLab clears LAB sessions/nullifiers/evaluations, restores serialize=1, leaves real data', () => {
  const real = realKey();
  const lab = getLabKey();
  redeem({ periodId: real.periodId, tokenB64: issueToken(real, '5025261001'), items: items(real.periodId) });
  setLabSerialize(false);
  redeem({ periodId: lab.periodId, tokenB64: issueToken(getLabKey(), null), items: items(lab.periodId) });
  expect(getLabConfig().signedCount).toBe(1);
  resetLab();
  expect(getLabConfig()).toMatchObject({ serialize: true, signedCount: 0, openSessions: 0 });
  const n = (sql: string) => (getDb().prepare(sql).get() as { n: number }).n;
  expect(n(`select count(*) n from nullifier where period_id = ${lab.periodId}`)).toBe(0);
  expect(n(`select count(*) n from evaluation where period_id = ${lab.periodId}`)).toBe(0);
  expect(n(`select count(*) n from nullifier where period_id = ${real.periodId}`)).toBe(1);
  expect(n(`select count(*) n from signing_session where key_id = ${real.id}`)).toBe(1);
});
