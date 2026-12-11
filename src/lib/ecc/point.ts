import { INFINITY, isInfinity, type AffinePoint, type Curve, type Point } from './curve';
import { mod, modInv, modSqrt } from './field';
import { p256 } from '@noble/curves/nist.js';

export function isOnCurve(c: Curve, P: Point): boolean {
  if (isInfinity(P)) return true;
  const { x, y } = P;
  if (x < 0n || x >= c.p || y < 0n || y >= c.p) return false;
  return mod(y * y, c.p) === mod(x * x * x + c.a * x + c.b, c.p);
}

export function equals(P: Point, Q: Point): boolean {
  if (isInfinity(P) || isInfinity(Q)) return isInfinity(P) && isInfinity(Q);
  return P.x === Q.x && P.y === Q.y;
}

/** -(x, y) = (x, -y). */
export function negate(c: Curve, P: Point): Point {
  return isInfinity(P) ? P : { x: P.x, y: mod(-P.y, c.p) };
}

/** Third step shared by add and double: xr = m² - xp - xq, yr = m(xp - xr) - yp (mod p). */
function finish(c: Curve, m: bigint, P: AffinePoint, Q: AffinePoint): AffinePoint {
  const xr = mod(m * m - P.x - Q.x, c.p);
  return { x: xr, y: mod(m * (P.x - xr) - P.y, c.p) };
}

/** Doubling: m = (3xp² + a) / (2yp). yp = 0 means the tangent is vertical, so 2P = O. */
export function double(c: Curve, P: Point): Point {
  if (isInfinity(P) || P.y === 0n) return INFINITY;
  const m = mod((3n * P.x * P.x + c.a) * modInv(2n * P.y, c.p), c.p);
  return finish(c, m, P, P);
}

/**
 * P-256 group operations go through @noble/curves (audited, constant-time scalar multiplication),
 * because they touch the server's secret x and nonce k. The TOY curve keeps the hand-written
 * formulas below, which the visualizations trace step by step; tests cross-check both.
 */
type NoblePoint = InstanceType<typeof p256.Point>;
const toNoble = (P: Point): NoblePoint => (isInfinity(P) ? p256.Point.ZERO : p256.Point.fromAffine(P));
const fromNoble = (P: NoblePoint): Point => (P.is0() ? INFINITY : P.toAffine());

/** P + Q: noble for P-256, the textbook formulas otherwise. */
export function add(c: Curve, P: Point, Q: Point): Point {
  return c.id === 'p256' ? fromNoble(toNoble(P).add(toNoble(Q))) : addRaw(c, P, Q);
}

/** Addition: m = (yq - yp) / (xq - xp); P = -Q gives O; P = Q falls back to doubling. */
export function addRaw(c: Curve, P: Point, Q: Point): Point {
  if (isInfinity(P)) return Q;
  if (isInfinity(Q)) return P;
  if (P.x === Q.x) return P.y === Q.y ? double(c, P) : INFINITY;
  const m = mod((Q.y - P.y) * modInv(Q.x - P.x, c.p), c.p);
  return finish(c, m, P, Q);
}

/** Bits of k, most significant first. */
function bitsMsb(k: bigint): number[] {
  return k.toString(2).split('').map(Number);
}

/** k·P with k reduced mod n (k = 0 gives O): noble on P-256, double-and-add otherwise. */
export function multiply(c: Curve, k: bigint, P: Point): Point {
  if (c.id !== 'p256') return multiplyRaw(c, k, P);
  const kk = mod(k, c.n);
  return kk === 0n || isInfinity(P) ? INFINITY : fromNoble(toNoble(P).multiply(kk));
}

/** k·P by our own double-and-add, MSB-first (any curve; used by the traces and cross-checks). */
export function multiplyRaw(c: Curve, k: bigint, P: Point): Point {
  return multiplyTrace(c, k, P).result;
}

export interface MulStep {
  bit: 0 | 1;
  op: 'double' | 'add';
  acc: Point;
}

/**
 * Same as multiply but records each step. The accumulator starts as P for the
 * top bit; every following bit does one `double`, plus one `add` if the bit is 1.
 * `acc` is the accumulator after the step.
 */
export function multiplyTrace(c: Curve, k: bigint, P: Point): { result: Point; steps: MulStep[] } {
  const kr = mod(k, c.n);
  if (kr === 0n || isInfinity(P)) return { result: INFINITY, steps: [] };
  const steps: MulStep[] = [];
  let acc: Point = P;
  for (const b of bitsMsb(kr).slice(1)) {
    const bit = b as 0 | 1;
    acc = double(c, acc);
    steps.push({ bit, op: 'double', acc });
    if (bit === 1) {
      acc = addRaw(c, acc, P);
      steps.push({ bit, op: 'add', acc });
    }
  }
  return { result: acc, steps };
}

export interface AddTrace {
  P: Point;
  Q: Point;
  slope: bigint | null;
  /** -(P+Q): the third intersection of the chord/tangent with the curve. */
  third: Point;
  result: Point;
  kind: 'add' | 'double' | 'inverse' | 'identity';
}

export function addTrace(c: Curve, P: Point, Q: Point): AddTrace {
  const result = addRaw(c, P, Q);
  const third = negate(c, result);
  if (isInfinity(P) || isInfinity(Q)) return { P, Q, slope: null, third, result, kind: 'identity' };
  if (isInfinity(result)) return { P, Q, slope: null, third, result, kind: 'inverse' };
  const line = chordLine(c, P, Q)!;
  return { P, Q, slope: line.m, third, result, kind: equals(P, Q) ? 'double' : 'add' };
}

/**
 * Line y = m·x + ν (mod p) through P and Q (tangent when P = Q).
 * Null when the line is vertical or either point is O.
 */
export function chordLine(c: Curve, P: Point, Q: Point): { m: bigint; nu: bigint } | null {
  if (isInfinity(P) || isInfinity(Q)) return null;
  let m: bigint;
  if (P.x === Q.x) {
    if (P.y !== Q.y || P.y === 0n) return null;
    m = mod((3n * P.x * P.x + c.a) * modInv(2n * P.y, c.p), c.p);
  } else {
    m = mod((Q.y - P.y) * modInv(Q.x - P.x, c.p), c.p);
  }
  return { m, nu: mod(P.y - m * P.x, c.p) };
}

/** All affine points of a small curve, ordered by x then y. Throws when p > 2^16. */
export function listPoints(c: Curve): AffinePoint[] {
  if (c.p > 65536n) throw new RangeError('curve too large to enumerate');
  const pts: AffinePoint[] = [];
  for (let x = 0n; x < c.p; x++) {
    const y = modSqrt(mod(x * x * x + c.a * x + c.b, c.p), c.p);
    if (y === null) continue;
    pts.push({ x, y });
    if (y !== 0n) pts.push({ x, y: c.p - y });
  }
  return pts;
}
