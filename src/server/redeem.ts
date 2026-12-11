import { randomBytes } from '../lib/ecc/random';
import { P256, TOY } from '../lib/ecc/curves';
import { fromBase64Url, toBase64Url } from '../lib/ecc/encoding';
import { CryptoError } from '../lib/errors';
import { decodeToken, nullifierOf, tokenBytes } from '../lib/blind/token';
import { verifyToken } from '../lib/blind/verify';
import { getDb } from './db';
import { ApiError } from './http';
import { getKeyForPeriod } from './keys';

export interface EvaluationItemInput {
  offeringId: number;
  scores: [number, number, number, number, number];
  comment?: string;
}

const invalid = (msg: string) => new ApiError(422, 'INVALID_EVALUATION', msg);

/** Defensive: items arrive as raw JSON, so every field is re-checked here. */
function validateItems(periodId: number, items: unknown): EvaluationItemInput[] {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) throw invalid('items must be a non-empty array');
  const db = getDb();
  const seen = new Set<number>();
  return items.map((raw: unknown) => {
    const it = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const { offeringId, scores, comment } = it;
    if (typeof offeringId !== 'number' || !Number.isSafeInteger(offeringId)) throw invalid('offeringId must be an integer');
    if (seen.has(offeringId)) throw invalid('duplicate offeringId');
    seen.add(offeringId);
    if (!db.prepare('SELECT 1 FROM offering WHERE id = ? AND period_id = ?').get(offeringId, periodId)) {
      throw invalid('offering does not belong to this period');
    }
    if (!Array.isArray(scores) || scores.length !== 5 || !scores.every((v) => Number.isInteger(v) && v >= 1 && v <= 5)) {
      throw invalid('scores must be 5 integers in 1..5');
    }
    if (comment !== undefined && (typeof comment !== 'string' || comment.length > 500)) throw invalid('comment must be a string of at most 500 characters');
    return { offeringId, scores: scores as EvaluationItemInput['scores'], comment };
  });
}

/**
 * Anonymous redemption. Verification is pure and happens outside the transaction; one BEGIN IMMEDIATE then
 * burns the nullifier and stores the evaluation atomically (a rejected double-spend leaves no trace).
 * Nothing here reads who the caller is, and nothing stored can identify them.
 */
export function redeem(p: { periodId: number; tokenB64: string; items: EvaluationItemInput[]; now?: Date }): {
  evaluationId: string;
  nullifier: string;
  receivedOn: string;
} {
  const key = getKeyForPeriod(p.periodId);
  let raw: Uint8Array;
  try {
    raw = fromBase64Url(p.tokenB64);
  } catch (e) {
    if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_TOKEN_ENCODING', 'Token bukan base64url yang valid');
    throw e;
  }
  // A token of the other curve's size was signed under another period's key: verifiably not ours.
  const otherSize = [TOY, P256].filter((c) => c.id !== key.curve.id).map(tokenBytes);
  if (otherSize.includes(raw.length)) throw new ApiError(403, 'INVALID_SIGNATURE', 'Tanda tangan token tidak valid untuk periode ini');
  let token;
  try {
    token = decodeToken(key.curve, p.tokenB64);
  } catch (e) {
    if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_TOKEN_ENCODING', 'Format token tidak valid');
    throw e;
  }
  if (!verifyToken(key.curve, key.X, token).ok) throw new ApiError(403, 'INVALID_SIGNATURE', 'Tanda tangan token tidak valid untuk periode ini');

  const items = validateItems(p.periodId, p.items);
  const nullifier = nullifierOf(token.m);
  const receivedOn = (p.now ?? new Date()).toISOString().slice(0, 10);
  const evaluationId = toBase64Url(randomBytes(16));
  const db = getDb();
  db.transaction(() => {
    const burned = db.prepare('INSERT OR IGNORE INTO nullifier (period_id, value, spent_on) VALUES (?, ?, ?)').run(p.periodId, nullifier, receivedOn);
    if (burned.changes === 0) throw new ApiError(409, 'TOKEN_SPENT', 'Token sudah dipakai');
    db.prepare('INSERT INTO evaluation (id, period_id, nullifier, token_b64, received_on) VALUES (?, ?, ?, ?, ?)').run(
      evaluationId, p.periodId, nullifier, p.tokenB64, receivedOn,
    );
    const ins = db.prepare('INSERT INTO evaluation_item (evaluation_id, offering_id, q1, q2, q3, q4, q5, comment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const it of items) ins.run(evaluationId, it.offeringId, ...it.scores, it.comment?.trim() || null);
  }).immediate();
  return { evaluationId, nullifier, receivedOn };
}
