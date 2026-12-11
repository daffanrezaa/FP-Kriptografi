import { CryptoError } from '../errors';
import type { AffinePoint, Curve } from '../ecc/curve';
import { isInfinity } from '../ecc/curve';
import { mod } from '../ecc/field';
import { add, equals, isOnCurve, multiply } from '../ecc/point';
import { randomBytes, randomScalar } from '../ecc/random';
import { MESSAGE_BYTES, type Token } from './token';
import { challenge } from './verify';

export interface BlindingState {
  readonly m: Uint8Array;
  readonly a: bigint;
  readonly b: bigint;
  readonly R: AffinePoint;
  readonly Rp: AffinePoint;
  readonly cp: bigint;
  readonly c: bigint;
}

export function newMessage(): Uint8Array {
  return randomBytes(MESSAGE_BYTES);
}

/**
 * Blind: pick a, b in [0, n-1]; R' = R + aG + bX; c' = H(R', X, m); send c = c' + b.
 * Retries with fresh a, b when R' = O or c = 0 (about 1% each on TOY).
 * `fixed` (tests, Linking Game "blinding OFF") cannot retry, so it throws instead.
 */
export function userBlind(
  curve: Curve,
  X: AffinePoint,
  R: AffinePoint,
  m: Uint8Array,
  fixed?: { a: bigint; b: bigint },
): BlindingState {
  if (!isOnCurve(curve, R) || !isOnCurve(curve, X)) throw new CryptoError('NOT_ON_CURVE');
  for (;;) {
    const a = fixed ? fixed.a : randomScalar(curve, 0n);
    const b = fixed ? fixed.b : randomScalar(curve, 0n);
    const Rp = add(curve, add(curve, R, multiply(curve, a, curve.G)), multiply(curve, b, X));
    const cp = isInfinity(Rp) ? 0n : challenge(curve, Rp, X, m);
    const c = mod(cp + b, curve.n);
    if (isInfinity(Rp) || c === 0n) {
      if (fixed) throw new CryptoError(isInfinity(Rp) ? 'INFINITY' : 'SCALAR_RANGE', 'fixed blinding unusable');
      continue;
    }
    return { m, a, b, R, Rp, cp, c };
  }
}

/** Unblind: s' = s + a, then check s'G = R' + c'X before accepting the token. */
export function userUnblind(curve: Curve, X: AffinePoint, st: BlindingState, s: bigint): Token {
  const sp = mod(s + st.a, curve.n);
  const left = multiply(curve, sp, curve.G);
  const right = add(curve, st.Rp, multiply(curve, st.cp, X));
  if (!equals(left, right)) throw new CryptoError('UNBLIND_CHECK_FAILED');
  return { m: st.m, c: st.cp, s: sp };
}
