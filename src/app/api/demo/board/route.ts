import { getDb } from '@/server/db';
import { json, route } from '@/server/http';
import { getSummary, listEvaluations, listIssuance } from '@/server/panitia';
import { seed } from '@/server/seed';

/**
 * Ensures the local SQLite demo DB is seeded and returns the side-by-side
 * educational view for /edom: server issuance log (with NRP, blinded values only)
 * alongside anonymous evaluations (no NRP, verifiable Blind Schnorr tokens).
 */
export const GET = route(() => {
  const db = getDb();
  const periodCount = (db.prepare('SELECT COUNT(*) AS n FROM period').get() as { n: number }).n;
  if (periodCount === 0) seed({ demo: true });

  const real = db.prepare("SELECT id FROM period WHERE kind = 'real'").get() as { id: number } | undefined;
  if (!real) return json({ periodId: null, students: [], summary: null, issuance: [], evaluations: [] });

  const students = db
    .prepare(
      `SELECT u.username AS nrp, u.name,
              EXISTS(SELECT 1 FROM issuance i WHERE i.user_id = u.id AND i.period_id = ? AND i.status = 'issued') AS issued
       FROM app_user u
       WHERE u.role = 'mahasiswa'
       ORDER BY u.username`,
    )
    .all(real.id) as { nrp: string; name: string; issued: number }[];

  return json({
    periodId: real.id,
    students: students.map((s) => ({ nrp: s.nrp, name: s.name, issued: Boolean(s.issued) })),
    summary: getSummary(real.id),
    issuance: listIssuance(real.id),
    evaluations: listEvaluations(real.id),
  });
});
