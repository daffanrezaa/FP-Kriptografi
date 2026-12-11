import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';
import { encodeToken } from '@/lib/blind/token';
import { getDb } from '@/server/db';
import { openSession, signSession } from '@/server/issuance';
import { getKeyForPeriod, getLabKey, type KeyRecord } from '@/server/keys';
import type { EvaluationItemInput } from '@/server/redeem';

export const realKey = (): KeyRecord =>
  getKeyForPeriod((getDb().prepare("SELECT id FROM period WHERE kind = 'real'").get() as { id: number }).id);
export { getLabKey };

export const userId = (nrp: string): number => (getDb().prepare('SELECT id FROM app_user WHERE username = ?').get(nrp) as { id: number }).id;

/** Full honest issuance through the services; returns the wire token. */
export function issueToken(key: KeyRecord, nrp: string | null): string {
  const uid = nrp === null ? null : userId(nrp);
  const sess = openSession({ key, userId: uid });
  const st = userBlind(key.curve, key.X, sess.R, newMessage());
  const s = signSession({ sessionId: sess.sessionId, userId: uid, c: st.c });
  return encodeToken(key.curve, userUnblind(key.curve, key.X, st, s));
}

export const offeringIds = (periodId: number): number[] =>
  (getDb().prepare('SELECT id FROM offering WHERE period_id = ? ORDER BY id').all(periodId) as { id: number }[]).map((o) => o.id);

export const items = (periodId: number, score = 4): EvaluationItemInput[] =>
  offeringIds(periodId).map((offeringId) => ({ offeringId, scores: [score, score, score, score, score], comment: 'ok' }));
