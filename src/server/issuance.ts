import { randomBytes } from '../lib/ecc/random';
import type { AffinePoint, Curve, CurveId } from '../lib/ecc/curve';
import { getCurve } from '../lib/ecc/curves';
import { pointHex, scalarFromHex, scalarHex, toBase64Url } from '../lib/ecc/encoding';
import { CryptoError } from '../lib/errors';
import { signerCommit, signerRespond } from '../lib/blind/signer';
import { getDb } from './db';
import { ApiError } from './http';
import { isSerialized, loadSecret, type KeyRecord } from './keys';

export const SESSION_TTL_MS = 30_000;

export interface OpenedSession {
  sessionId: string;
  curve: CurveId;
  R: AffinePoint;
  expiresAt: number;
}

interface SessionRow {
  id: string;
  key_id: number;
  user_id: number | null;
  status: 'open' | 'signed' | 'expired';
  k_hex: string | null;
  expires_at: number;
  curve: CurveId;
}

/**
 * Round 1. One BEGIN IMMEDIATE transaction: expire stale sessions (erasing k), enforce the
 * per-(NRP, period) quota, enforce one open session per key when serializing (ROS mitigation),
 * then commit a fresh nonce k (stored only until sign/expire).
 */
export function openSession(p: { key: KeyRecord; userId: number | null; now?: number }): OpenedSession {
  const { key, userId } = p;
  const now = p.now ?? Date.now();
  const db = getDb();
  return db
    .transaction((): OpenedSession => {
      db.prepare("UPDATE signing_session SET status = 'expired', k_hex = NULL WHERE status = 'open' AND expires_at < ?").run(now);

      if (key.periodKind === 'real') {
        if (userId === null) throw new ApiError(401, 'UNAUTHENTICATED', 'Login diperlukan');
        const done = db.prepare("SELECT 1 FROM issuance WHERE user_id = ? AND period_id = ? AND status = 'issued'").get(userId, key.periodId);
        if (done) throw new ApiError(409, 'ALREADY_ISSUED', 'Token periode ini sudah pernah diterbitkan');
      } else if (userId !== null) {
        throw new ApiError(400, 'BAD_REQUEST', 'lab sessions are anonymous');
      }

      if (isSerialized(key)) {
        const open = db.prepare("SELECT MAX(expires_at) AS until FROM signing_session WHERE key_id = ? AND status = 'open'").get(key.id) as {
          until: number | null;
        };
        if (open.until !== null) {
          const retry = Math.max(1, Math.ceil((open.until - now) / 1000));
          throw new ApiError(409, 'SESSION_BUSY', 'Ada sesi penandatanganan lain yang sedang terbuka', { 'Retry-After': String(retry) });
        }
      }

      const { k, R } = signerCommit(key.curve);
      const id = toBase64Url(randomBytes(16));
      const expiresAt = now + SESSION_TTL_MS;
      db.prepare(
        "INSERT INTO signing_session (id, key_id, user_id, status, r_hex, k_hex, opened_at, expires_at) VALUES (?, ?, ?, 'open', ?, ?, ?, ?)",
      ).run(id, key.id, userId, pointHex(key.curve, R), scalarHex(key.curve, k), now, expiresAt);
      if (key.periodKind === 'real') {
        db.prepare(
          `INSERT INTO issuance (user_id, period_id, session_id, status) VALUES (?, ?, ?, 'pending')
           ON CONFLICT (user_id, period_id) DO UPDATE SET session_id = excluded.session_id`,
        ).run(userId, key.periodId, id);
      }
      return { sessionId: id, curve: key.curve.id, R, expiresAt };
    })
    .immediate();
}

function loadSession(sessionId: string): SessionRow {
  const row = getDb()
    .prepare(
      `SELECT s.id, s.key_id, s.user_id, s.status, s.k_hex, s.expires_at, k.curve
       FROM signing_session s JOIN signing_key k ON k.id = s.key_id WHERE s.id = ?`,
    )
    .get(sessionId) as SessionRow | undefined;
  if (!row) throw new ApiError(404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan');
  return row;
}

/**
 * Round 2: s = k + c·x. The session is single-use: k is erased in the same transaction that
 * stores s, so a second challenge can never be answered with the same nonce.
 */
export function signSession(p: { sessionId: string; userId: number | null; c: bigint; now?: number }): bigint {
  const now = p.now ?? Date.now();
  const db = getDb();
  const result = db
    .transaction((): { s: bigint } | { expired: true } => {
      const row = loadSession(p.sessionId);
      if (row.user_id !== p.userId) throw new ApiError(403, 'SESSION_NOT_OWNED', 'Sesi milik pengguna lain');
      if (row.status === 'signed') throw new ApiError(409, 'SESSION_CLOSED', 'Sesi sudah selesai');
      if (row.status === 'expired') throw new ApiError(410, 'SESSION_EXPIRED', 'Sesi sudah kedaluwarsa');
      if (row.expires_at < now) {
        db.prepare("UPDATE signing_session SET status = 'expired', k_hex = NULL WHERE id = ?").run(row.id);
        return { expired: true };
      }
      const curve = getCurve(row.curve);
      let s: bigint;
      try {
        s = signerRespond(curve, scalarFromHex(curve, row.k_hex as string), loadSecret(row.key_id), p.c);
      } catch (e) {
        if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_SCALAR', 'Challenge di luar rentang');
        throw e;
      }
      db.prepare("UPDATE signing_session SET status = 'signed', k_hex = NULL, c_hex = ?, s_hex = ?, signed_at = ? WHERE id = ?").run(
        scalarHex(curve, p.c),
        scalarHex(curve, s),
        now,
        row.id,
      );
      db.prepare("UPDATE issuance SET status = 'issued' WHERE session_id = ?").run(row.id);
      return { s };
    })
    .immediate();
  if ('expired' in result) throw new ApiError(410, 'SESSION_EXPIRED', 'Sesi sudah kedaluwarsa');
  return result.s;
}

/** Wire-level wrapper shared by /api/token/sign and /api/lab/sign: hex challenge in, hex s out. */
export function signSessionHex(p: { sessionId: string; userId: number | null; cHex: string; now?: number }): string {
  const curve: Curve = getCurve(loadSession(p.sessionId).curve);
  let c: bigint;
  try {
    c = scalarFromHex(curve, p.cHex);
  } catch (e) {
    if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_SCALAR', 'Challenge bukan skalar heksadesimal yang valid');
    throw e;
  }
  return scalarHex(curve, signSession({ sessionId: p.sessionId, userId: p.userId, c, now: p.now }));
}

