import type { AffinePoint, Curve, Point } from '../ecc/curve';
import { isInfinity } from '../ecc/curve';
import { concatBytes, encodePoint } from '../ecc/encoding';
import { hashToScalar } from '../ecc/hash';
import { add, equals, multiply, negate } from '../ecc/point';
import { MESSAGE_BYTES, type Token } from './token';

export function challengeDst(c: Curve): string {
  return `EDOM-BlindSchnorr-V1-${c.dstTag}-SHA256`;
}

/** c' = H(R' || X || m), hashed to a scalar mod n with a curve-specific DST. */
export function challenge(c: Curve, Rp: AffinePoint, X: AffinePoint, m: Uint8Array): bigint {
  return hashToScalar(c, challengeDst(c), concatBytes(encodePoint(c, Rp), encodePoint(c, X), m));
}

export type VerifyFailure = 'BAD_MESSAGE_LENGTH' | 'SCALAR_RANGE' | 'R_INFINITY' | 'CHALLENGE_MISMATCH';
export type VerifyResult = { ok: true; Rp: AffinePoint } | { ok: false; reason: VerifyFailure };

/**
 * Verify (m, c', s') under public key X: recompute R' = s'G - c'X, then require
 * R' != O and c' = H(R', X, m). c', s' in [0, n-1] (s' = 0 is valid, ~1% on TOY).
 */
export function verifyToken(c: Curve, X: AffinePoint, t: Token): VerifyResult {
  if (t.m.length !== MESSAGE_BYTES) return { ok: false, reason: 'BAD_MESSAGE_LENGTH' };
  if (t.c < 0n || t.c >= c.n || t.s < 0n || t.s >= c.n) return { ok: false, reason: 'SCALAR_RANGE' };
  const Rp = add(c, multiply(c, t.s, c.G), negate(c, multiply(c, t.c, X)));
  if (isInfinity(Rp)) return { ok: false, reason: 'R_INFINITY' };
  if (challenge(c, Rp, X, t.m) !== t.c) return { ok: false, reason: 'CHALLENGE_MISMATCH' };
  return { ok: true, Rp };
}

/** The check s'G = R' + c'X with both sides exposed (for the VerifyOrbs scene). */
export function verifyEquation(
  c: Curve,
  X: AffinePoint,
  Rp: AffinePoint,
  t: Token,
): { left: Point; right: Point; ok: boolean } {
  const left = multiply(c, t.s, c.G);
  const right = add(c, Rp, multiply(c, challenge(c, Rp, X, t.m), X));
  return { left, right, ok: equals(left, right) };
}
