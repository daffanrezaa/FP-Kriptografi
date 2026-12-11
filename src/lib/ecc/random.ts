import { bitLength } from './field';
import type { Curve } from './curve';
import { os2ip } from './encoding';

/** Cryptographically secure random bytes (Web Crypto, works in browser and Node). */
export function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  crypto.getRandomValues(out);
  return out;
}

/**
 * Uniform scalar in [min, n-1] by rejection sampling: draw scalarBytes, mask to
 * bitLength(n) bits, retry when out of range. No modulo bias.
 */
export function randomScalar(c: Curve, min: 0n | 1n = 1n): bigint {
  const mask = (1n << BigInt(bitLength(c.n))) - 1n;
  for (;;) {
    const v = os2ip(randomBytes(c.scalarBytes)) & mask;
    if (v >= min && v < c.n) return v;
  }
}
