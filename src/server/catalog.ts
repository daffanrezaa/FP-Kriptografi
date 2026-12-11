import type { PeriodDto } from '../lib/api/types';
import { pointHex } from '../lib/ecc/encoding';
import { getDb } from './db';
import { getKeyForPeriod, isSerialized } from './keys';

/** Public period list with each period's public key and offerings (what /evaluasi renders). */
export function listPeriods(): PeriodDto[] {
  const db = getDb();
  const periods = db.prepare('SELECT id, code, label, kind FROM period ORDER BY id').all() as Pick<PeriodDto, 'id' | 'code' | 'label' | 'kind'>[];
  const offerings = db.prepare(
    `SELECT o.id, c.name AS course, l.name AS lecturer, o.class_code AS classCode FROM offering o
     JOIN course c ON c.id = o.course_id JOIN lecturer l ON l.id = o.lecturer_id WHERE o.period_id = ? ORDER BY o.id`,
  );
  return periods.flatMap((p) => {
    let key;
    try {
      key = getKeyForPeriod(p.id);
    } catch {
      return []; // period without a key cannot issue tokens yet
    }
    return [{ ...p, curve: key.curve.id, X: pointHex(key.curve, key.X), serialize: isSerialized(key), offerings: offerings.all(p.id) as PeriodDto['offerings'] }];
  });
}

export function enrollmentsOf(userId: number): { periodId: number; offeringId: number }[] {
  return getDb()
    .prepare('SELECT o.period_id AS periodId, e.offering_id AS offeringId FROM enrollment e JOIN offering o ON o.id = e.offering_id WHERE e.user_id = ? ORDER BY e.offering_id')
    .all(userId) as { periodId: number; offeringId: number }[];
}
