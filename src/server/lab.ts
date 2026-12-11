import type { LabConfigDto } from '../lib/api/types';
import { pointHex } from '../lib/ecc/encoding';
import { getDb } from './db';
import { getLabKey } from './keys';

export function getLabConfig(now = Date.now()): LabConfigDto {
  const key = getLabKey();
  const count = (where: string, ...args: unknown[]): number =>
    (getDb().prepare(`SELECT COUNT(*) n FROM signing_session WHERE key_id = ? AND ${where}`).get(key.id, ...args) as { n: number }).n;
  return {
    periodId: key.periodId,
    X: pointHex(key.curve, key.X),
    serialize: key.serialize,
    openSessions: count("status = 'open' AND expires_at >= ?", now),
    signedCount: count("status = 'signed'"),
  };
}

/** Only the LAB key can be toggled; the WHERE clause keys on the lab period, never a real one. */
export function setLabSerialize(on: boolean): LabConfigDto {
  const key = getLabKey();
  getDb().prepare('UPDATE signing_key SET serialize = ? WHERE id = ?').run(on ? 1 : 0, key.id);
  return getLabConfig();
}

/** Wipes LAB sessions, nullifiers and evaluations and restores serialize=1. Real periods are untouched. */
export function resetLab(): void {
  const key = getLabKey();
  const db = getDb();
  db.transaction(() => {
    db.prepare('DELETE FROM evaluation WHERE period_id = ?').run(key.periodId); // items cascade
    db.prepare('DELETE FROM nullifier WHERE period_id = ?').run(key.periodId);
    db.prepare('DELETE FROM signing_session WHERE key_id = ?').run(key.id);
    db.prepare('UPDATE signing_key SET serialize = 1 WHERE id = ?').run(key.id);
  }).immediate();
}
