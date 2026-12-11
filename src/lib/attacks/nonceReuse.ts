import type { Curve } from '../ecc/curve';
import { mod, modInv } from '../ecc/field';

export interface NonceReuseRecovery {
  x: bigint;
  k: bigint;
}

/**
 * Recovers the signer's secret key x and repeated nonce k from two signatures
 * s1 = k + c1·x (mod n) and s2 = k + c2·x (mod n) produced with the same k.
 */
export function recoverKeyFromNonceReuse(
  curve: Curve,
  c1: bigint,
  s1: bigint,
  c2: bigint,
  s2: bigint,
): NonceReuseRecovery {
  const dc = mod(c1 - c2, curve.n);
  const ds = mod(s1 - s2, curve.n);
  const x = mod(ds * modInv(dc, curve.n), curve.n);
  const k = mod(s1 - c1 * x, curve.n);
  return { x, k };
}
