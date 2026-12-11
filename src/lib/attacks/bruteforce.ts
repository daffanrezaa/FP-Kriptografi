import { CryptoError } from '../errors';
import type { AffinePoint, Curve, Point } from '../ecc/curve';
import { isInfinity } from '../ecc/curve';
import { mod } from '../ecc/field';
import { add, equals, multiply } from '../ecc/point';
import { randomScalar } from '../ecc/random';
import type { Token } from '../blind/token';
import { newMessage } from '../blind/user';
import { challenge } from '../blind/verify';

export interface BruteForceResult {
  x: bigint;
  tries: number;
  points: AffinePoint[];
}

/**
 * Exhaustive ECDLP solver: computes G, 2G, 3G, ... until k·G = X.
 * Only permitted on small toy curves (n <= 2^20).
 */
export function bruteForceDlog(curve: Curve, targetX: AffinePoint): BruteForceResult {
  if (curve.n > 1n << 20n) {
    throw new CryptoError('SCALAR_RANGE', `Brute-force ECDLP tidak praktis untuk kurva ${curve.id} (n terlalu besar).`);
  }
  const points: AffinePoint[] = [];
  let acc: Point = curve.G;
  for (let k = 1n; k < curve.n; k++) {
    if (!isInfinity(acc)) {
      points.push(acc);
      if (equals(acc, targetX)) {
        return { x: k, tries: Number(k), points };
      }
    }
    acc = add(curve, acc, curve.G);
  }
  throw new CryptoError('NOT_ON_CURVE', 'Target X tidak ditemukan pada subgrup G.');
}

/** Mints a valid Schnorr token directly using a stolen private key x (proves key compromise). */
export function forgeToken(curve: Curve, x: bigint, msg: Uint8Array = newMessage()): Token {
  const X = multiply(curve, x, curve.G) as AffinePoint;
  for (;;) {
    const k = randomScalar(curve);
    const R = multiply(curve, k, curve.G);
    if (isInfinity(R)) continue;
    const c = challenge(curve, R, X, msg);
    if (c === 0n) continue;
    const s = mod(k + c * x, curve.n);
    return { m: msg, c, s };
  }
}

export interface RhoEstimate {
  log2Ops: number;
  yearsAtRate: number;
  universeAgeMultiple: number;
}

const SECONDS_PER_YEAR = 365.25 * 24 * 3600;
const UNIVERSE_AGE_YEARS = 13.8e9;

/** Pollard's Rho complexity estimate: ~sqrt(pi * n / 2) group operations. */
export function rhoEstimate(curve: Curve, opsPerSec = 1e9): RhoEstimate {
  const bits = curve.n.toString(2).length;
  const log2Ops = (bits - 1) / 2 + 0.5 * Math.log2(Math.PI / 2);
  const ops = 2 ** log2Ops;
  const yearsAtRate = ops / (Math.max(1, opsPerSec) * SECONDS_PER_YEAR);
  return {
    log2Ops: Math.round(log2Ops * 10) / 10,
    yearsAtRate,
    universeAgeMultiple: yearsAtRate / UNIVERSE_AGE_YEARS,
  };
}
