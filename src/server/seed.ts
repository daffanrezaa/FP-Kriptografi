import { hashPassword } from './auth';
import { getDb } from './db';
import { newMessage, userBlind, userUnblind } from '../lib/blind/user';
import { encodeToken } from '../lib/blind/token';
import { createKey, getKeyForPeriod } from './keys';
import { openSession, signSession } from './issuance';
import { redeem } from './redeem';

// Demo/test values only (also listed in .env.example and README dev notes).
const STUDENT_PASSWORD = 'edom-demo';
const NAMES = [
  'Aisyah Putri', 'Bagas Pratama', 'Citra Lestari', 'Dimas Saputra', 'Eka Wulandari', 'Fajar Nugroho',
  'Gita Maharani', 'Hendra Wijaya', 'Indah Permata', 'Joko Santoso', 'Kirana Dewi', 'Lukman Hakim',
];

/** Idempotent: re-running adds only what is missing. */
export function seed(opts: { demo: boolean }): void {
  const db = getDb();
  db.transaction(() => {
    const userId = (username: string, name: string, role: string, password: string): number => {
      const found = db.prepare('SELECT id FROM app_user WHERE username = ?').get(username) as { id: number } | undefined;
      if (found) return found.id;
      return Number(
        db
          .prepare('INSERT INTO app_user (username, name, role, password_hash) VALUES (?, ?, ?, ?)')
          .run(username, name, role, hashPassword(password)).lastInsertRowid,
      );
    };
    const row = (sql: string, ...args: unknown[]): number => (db.prepare(sql).get(...args) as { id: number }).id;

    const students = NAMES.map((name, i) => userId(`50252610${String(i + 1).padStart(2, '0')}`, name, 'mahasiswa', STUDENT_PASSWORD));
    userId('panitia', 'Panitia IPD', 'panitia', process.env.PANITIA_PASSWORD ?? 'panitia-demo');

    for (const [code, label, kind] of [['2026-GANJIL', 'Semester Ganjil 2026/2027', 'real'], ['LAB', 'Latihan (Attack Lab)', 'lab']]) {
      db.prepare('INSERT OR IGNORE INTO period (code, label, kind) VALUES (?, ?, ?)').run(code, label, kind);
    }
    const real = row("SELECT id FROM period WHERE code = '2026-GANJIL'");
    const lab = row("SELECT id FROM period WHERE code = 'LAB'");
    // Keys are generated here, never hard-coded: real period = P-256, LAB = TOY.
    for (const [periodId, curve] of [[real, 'p256'], [lab, 'toy']] as const) {
      if (!db.prepare('SELECT 1 FROM signing_key WHERE period_id = ?').get(periodId)) createKey(periodId, curve);
    }

    const lecturers = [
      ['198001012005011001', 'Dr. Rahmat Hidayat'],
      ['198203152006042002', 'Prof. Sari Kusuma'],
      ['197905202003121003', 'Ir. Budi Santoso'],
    ] as const;
    for (const [nip, name] of lecturers) db.prepare('INSERT OR IGNORE INTO lecturer (nip, name) VALUES (?, ?)').run(nip, name);
    const courses = [['KI-KRIPTO', 'Kriptografi'], ['KI-JARKOM', 'Jaringan Komputer'], ['KI-BASDAT', 'Basis Data'], ['LAB-000', 'Mata Kuliah Latihan']] as const;
    for (const [code, name] of courses) db.prepare('INSERT OR IGNORE INTO course (code, name) VALUES (?, ?)').run(code, name);

    const offer = (periodId: number, courseCode: string, nip: string): number => {
      const courseId = row('SELECT id FROM course WHERE code = ?', courseCode);
      const lecturerId = row('SELECT id FROM lecturer WHERE nip = ?', nip);
      db.prepare('INSERT OR IGNORE INTO offering (period_id, course_id, lecturer_id, class_code) VALUES (?, ?, ?, ?)').run(periodId, courseId, lecturerId, 'A');
      return row('SELECT id FROM offering WHERE period_id = ? AND course_id = ? AND class_code = ?', periodId, courseId, 'A');
    };
    const realOfferings = [
      offer(real, 'KI-KRIPTO', lecturers[0][0]),
      offer(real, 'KI-JARKOM', lecturers[1][0]),
      offer(real, 'KI-BASDAT', lecturers[2][0]),
    ];
    offer(lab, 'LAB-000', lecturers[0][0]);

    // Identical class combination for everyone: the enrollment set is not a fingerprint.
    for (const s of students) {
      for (const o of realOfferings) db.prepare('INSERT OR IGNORE INTO enrollment (user_id, offering_id) VALUES (?, ?)').run(s, o);
    }
  }).immediate();
  if (opts.demo) seedDemo();
}

/** Runs the real protocol through the same services as the API; 1001..1005 issue + redeem, 1006 issues only. */
function seedDemo(): void {
  const db = getDb();
  const periodId = (db.prepare("SELECT id FROM period WHERE kind = 'real'").get() as { id: number }).id;
  const key = getKeyForPeriod(periodId);
  const offerings = (db.prepare('SELECT id FROM offering WHERE period_id = ? ORDER BY id').all(periodId) as { id: number }[]).map((o) => o.id);
  const comments = ['Penjelasannya jelas.', 'Tugasnya terlalu banyak, tapi bermanfaat.', undefined, 'Tolong kasih slide lebih awal.', undefined];
  for (let n = 1; n <= 6; n++) {
    const user = db.prepare('SELECT id FROM app_user WHERE username = ?').get(`50252610${String(n).padStart(2, '0')}`) as { id: number };
    if (db.prepare("SELECT 1 FROM issuance WHERE user_id = ? AND period_id = ? AND status = 'issued'").get(user.id, periodId)) continue;
    const sess = openSession({ key, userId: user.id });
    const st = userBlind(key.curve, key.X, sess.R, newMessage());
    const token = userUnblind(key.curve, key.X, st, signSession({ sessionId: sess.sessionId, userId: user.id, c: st.c }));
    if (n > 5) continue;
    const items = offerings.map((offeringId, i) => ({
      offeringId,
      scores: Array.from({ length: 5 }, () => 3 + Math.floor(Math.random() * 3)) as [number, number, number, number, number],
      comment: comments[(n + i) % comments.length],
    }));
    redeem({ periodId, tokenB64: encodeToken(key.curve, token), items });
  }
}
