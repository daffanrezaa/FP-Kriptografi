import type {
  EvaluationRowDto, IssuanceRowDto, NullifierRowDto, Scores, SummaryDto,
} from '../lib/api/types';
import { getDb } from './db';
import { ApiError } from './http';

function assertPeriod(periodId: number): void {
  if (!getDb().prepare('SELECT 1 FROM period WHERE id = ?').get(periodId)) throw new ApiError(404, 'PERIOD_NOT_FOUND', 'Periode tidak ditemukan');
}

const count = (sql: string, ...args: unknown[]): number => (getDb().prepare(sql).get(...args) as { n: number }).n;
const round2 = (v: number | null): number => Math.round((v ?? 0) * 100) / 100;

export function getSummary(periodId: number, now = Date.now()): SummaryDto {
  assertPeriod(periodId);
  const db = getDb();
  const aggregates = (
    db
      .prepare(
        `SELECT o.id AS offeringId, c.name AS course, l.name AS lecturer, COUNT(i.evaluation_id) AS count,
                AVG(i.q1) a1, AVG(i.q2) a2, AVG(i.q3) a3, AVG(i.q4) a4, AVG(i.q5) a5
         FROM offering o JOIN course c ON c.id = o.course_id JOIN lecturer l ON l.id = o.lecturer_id
         LEFT JOIN evaluation_item i ON i.offering_id = o.id
         WHERE o.period_id = ? GROUP BY o.id ORDER BY o.id`,
      )
      .all(periodId) as Record<string, number | string | null>[]
  ).map((r) => ({
    offeringId: r.offeringId as number,
    course: r.course as string,
    lecturer: r.lecturer as string,
    count: r.count as number,
    avg: [r.a1, r.a2, r.a3, r.a4, r.a5].map((v) => round2(v as number | null)) as Scores,
  }));
  return {
    issued: count("SELECT COUNT(*) n FROM issuance WHERE period_id = ? AND status = 'issued'", periodId),
    pending: count("SELECT COUNT(*) n FROM issuance WHERE period_id = ? AND status = 'pending'", periodId),
    openSessions: count(
      "SELECT COUNT(*) n FROM signing_session s JOIN signing_key k ON k.id = s.key_id WHERE k.period_id = ? AND s.status = 'open' AND s.expires_at >= ?",
      periodId, now,
    ),
    evaluations: count('SELECT COUNT(*) n FROM evaluation WHERE period_id = ?', periodId),
    nullifiers: count('SELECT COUNT(*) n FROM nullifier WHERE period_id = ?', periodId),
    aggregates,
  };
}

/** The server's side of the story: who got a signature and the blinded values it saw. Never k. */
export function listIssuance(periodId: number): IssuanceRowDto[] {
  assertPeriod(periodId);
  const rows = getDb()
    .prepare(
      `SELECT s.id, u.username, u.name, s.status, s.r_hex, s.c_hex, s.s_hex, s.opened_at, s.signed_at
       FROM signing_session s JOIN signing_key k ON k.id = s.key_id JOIN app_user u ON u.id = s.user_id
       WHERE k.period_id = ? ORDER BY s.opened_at, s.rowid`,
    )
    .all(periodId) as Record<string, string | number | null>[];
  return rows.map((r) => ({
    sessionId: r.id as string,
    nrp: r.username as string,
    name: r.name as string,
    status: r.status as IssuanceRowDto['status'],
    R: r.r_hex as string,
    c: r.c_hex as string | null,
    s: r.s_hex as string | null,
    openedAt: r.opened_at as number,
    signedAt: r.signed_at as number | null,
  }));
}

/** Anonymous side: ordered by random id, so row order says nothing about issuance order. */
export function listEvaluations(periodId: number): EvaluationRowDto[] {
  assertPeriod(periodId);
  const db = getDb();
  const items = db
    .prepare(
      `SELECT i.evaluation_id, i.offering_id, i.q1, i.q2, i.q3, i.q4, i.q5, i.comment
       FROM evaluation_item i JOIN evaluation e ON e.id = i.evaluation_id WHERE e.period_id = ? ORDER BY i.offering_id`,
    )
    .all(periodId) as Record<string, string | number | null>[];
  const byEval = new Map<string, EvaluationRowDto['items']>();
  for (const r of items) {
    const list = byEval.get(r.evaluation_id as string) ?? [];
    list.push({ offeringId: r.offering_id as number, scores: [r.q1, r.q2, r.q3, r.q4, r.q5] as Scores, comment: r.comment as string | null });
    byEval.set(r.evaluation_id as string, list);
  }
  const evals = db.prepare('SELECT id, received_on, token_b64 FROM evaluation WHERE period_id = ? ORDER BY id').all(periodId) as {
    id: string; received_on: string; token_b64: string;
  }[];
  return evals.map((e) => ({ id: e.id, receivedOn: e.received_on, token: e.token_b64, items: byEval.get(e.id) ?? [] }));
}

export function listNullifiers(periodId: number): NullifierRowDto[] {
  assertPeriod(periodId);
  return (getDb().prepare('SELECT value, spent_on FROM nullifier WHERE period_id = ? ORDER BY value').all(periodId) as { value: string; spent_on: string }[]).map(
    (r) => ({ nullifier: r.value, spentOn: r.spent_on }),
  );
}
