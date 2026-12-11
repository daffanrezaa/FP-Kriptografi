import { CryptoError } from '../errors';
import type { AffinePoint, Curve } from '../ecc/curve';
import { mod } from '../ecc/field';
import { multiply } from '../ecc/point';
import { randomScalar } from '../ecc/random';

export interface KeyPair {
  readonly x: bigint;
  readonly X: AffinePoint;
}

/** Secret x uniform in [1, n-1], public X = xG. */
export function generateKeyPair(c: Curve): KeyPair {
  const x = randomScalar(c);
  return { x, X: multiply(c, x, c.G) as AffinePoint };
}

/** Round 1: fresh nonce k in [1, n-1] and commitment R = kG. k must be erased after signing. */
export function signerCommit(c: Curve): { k: bigint; R: AffinePoint } {
  const k = randomScalar(c);
  return { k, R: multiply(c, k, c.G) as AffinePoint };
}

/** Round 2: s = k + c·x mod n. Rejects a blinded challenge outside [1, n-1]. */
export function signerRespond(c: Curve, k: bigint, x: bigint, cBlind: bigint): bigint {
  if (cBlind < 1n || cBlind >= c.n) throw new CryptoError('SCALAR_RANGE', 'challenge out of range');
  return mod(k + cBlind * x, c.n);
}
