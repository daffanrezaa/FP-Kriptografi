import fc from 'fast-check';
import { p256 } from '@noble/curves/nist.js';
import { TOY, P256 } from '@/lib/ecc/curves';
import { INFINITY, isInfinity, type AffinePoint, type Curve, type Point } from '@/lib/ecc/curve';
import {
  add,
  addRaw,
  multiplyRaw,
  addTrace,
  chordLine,
  double,
  equals,
  isOnCurve,
  listPoints,
  multiply,
  multiplyTrace,
  negate,
} from '@/lib/ecc/point';
import { mod } from '@/lib/ecc/field';

test('TOY has 102 affine points, all on curve, group order 103', () => {
  const pts = listPoints(TOY);
  expect(pts).toHaveLength(102);
  for (const P of pts) expect(isOnCurve(TOY, P)).toBe(true);
  // order of G by repeated addition (multiply reduces k mod n, so it cannot prove the order)
  let Q: Point = TOY.G;
  let order = 1;
  while (!isInfinity(Q)) {
    Q = add(TOY, Q, TOY.G);
    order++;
  }
  expect(order).toBe(103);
});

test('slide example on y²=x³+x+6 mod 11: P(2,4)+Q(5,9)=(8,8), 2P=(5,9)', () => {
  const C11: Curve = { ...TOY, p: 11n, a: 1n, b: 6n, n: 13n, G: { x: 2n, y: 4n } };
  expect(add(C11, { x: 2n, y: 4n }, { x: 5n, y: 9n })).toEqual({ x: 8n, y: 8n });
  expect(double(C11, { x: 2n, y: 4n })).toEqual({ x: 5n, y: 9n });
});

test('group laws exhaustive on TOY sample', () => {
  const pts = listPoints(TOY).slice(0, 20);
  for (const P of pts)
    for (const Q of pts) {
      expect(equals(add(TOY, P, Q), add(TOY, Q, P))).toBe(true);
      expect(isInfinity(add(TOY, P, negate(TOY, P)))).toBe(true);
    }
});

// our hand-written formulas (multiplyRaw/addRaw) against noble, which P-256 uses in production
test('P-256 own double-and-add matches noble (fast-check 200)', () => {
  fc.assert(
    fc.property(fc.bigInt(1n, P256.n - 1n), (k) => {
      const ours = multiplyRaw(P256, k, P256.G) as AffinePoint;
      const ref = p256.Point.BASE.multiply(k).toAffine();
      expect([ours.x, ours.y]).toEqual([ref.x, ref.y]);
    }),
    { numRuns: 200 },
  );
}, 15_000);

test('P-256 add of P and −P is O (k + (n − k) = n)', () => {
  expect(isInfinity(add(P256, multiply(P256, P256.n - 49n, P256.G), multiply(P256, 49n, P256.G)))).toBe(true);
});

test('P-256 add matches noble (50 runs)', () => {
  fc.assert(
    fc.property(fc.bigInt(1n, P256.n - 1n), fc.bigInt(1n, P256.n - 1n), (k1, k2) => {
      const ours = addRaw(P256, multiplyRaw(P256, k1, P256.G), multiplyRaw(P256, k2, P256.G));
      const ref = p256.Point.BASE.multiply(k1).add(p256.Point.BASE.multiply(k2));
      if (ref.is0()) {
        expect(isInfinity(ours)).toBe(true);
        return;
      }
      const r = ref.toAffine();
      expect(ours).toEqual({ x: r.x, y: r.y });
    }),
    { numRuns: 50 },
  );
});

test('multiplyTrace.result equals multiply and steps follow bits of k', () => {
  const { result, steps } = multiplyTrace(TOY, 77n, TOY.G);
  expect(equals(result, multiply(TOY, 77n, TOY.G))).toBe(true);
  // 77 = 0b1001101: acc starts at P for the top bit, then 6 doubles and 3 adds
  expect(steps.filter((s) => s.op === 'double')).toHaveLength(6);
  expect(steps.filter((s) => s.op === 'add')).toHaveLength(3);
});

test('addTrace exposes third point = -(P+Q) and its kind', () => {
  const t = addTrace(TOY, TOY.G, multiply(TOY, 5n, TOY.G));
  expect(t.kind).toBe('add');
  expect(equals(t.third, negate(TOY, t.result))).toBe(true);
  expect(addTrace(TOY, TOY.G, TOY.G).kind).toBe('double');
  expect(addTrace(TOY, TOY.G, negate(TOY, TOY.G)).kind).toBe('inverse');
  expect(addTrace(TOY, INFINITY, TOY.G).kind).toBe('identity');
});

test('multiply(0) and multiply(n) are INFINITY', () => {
  for (const c of [TOY, P256]) {
    expect(isInfinity(multiply(c, 0n, c.G))).toBe(true);
    expect(isInfinity(multiply(c, c.n, c.G))).toBe(true);
  }
});

test('chordLine hits exactly P, Q and the third point on TOY', () => {
  const pts = listPoints(TOY);
  const pairs: [AffinePoint, AffinePoint][] = [];
  for (let i = 0; i < pts.length; i += 7)
    for (let j = 0; j < pts.length; j += 11) pairs.push([pts[i]!, pts[j]!]);
  let checked = 0;
  for (const [P, Q] of pairs) {
    const line = chordLine(TOY, P, Q);
    const { third, kind } = addTrace(TOY, P, Q);
    if (kind === 'inverse') {
      expect(line).toBeNull();
      continue;
    }
    expect(line).not.toBeNull();
    const hit = new Set<string>();
    for (let x = 0n; x < TOY.p; x++) {
      const y = mod(line!.m * x + line!.nu, TOY.p);
      if (isOnCurve(TOY, { x, y })) hit.add(`${x},${y}`);
    }
    const want = new Set([P, Q, third as AffinePoint].map((pt) => `${pt.x},${pt.y}`));
    expect(hit).toEqual(want);
    checked++;
  }
  expect(checked).toBeGreaterThan(20);
  expect(chordLine(TOY, INFINITY, TOY.G)).toBeNull();
});

test('P-256 production path (noble) agrees with the own formulas, including k = 0 and k ≡ 0 mod n', () => {
  for (const k of [0n, 1n, 2n, P256.n, P256.n + 5n, 0xdeadbeefn]) {
    expect(multiply(P256, k, P256.G)).toEqual(multiplyRaw(P256, k, P256.G));
  }
  const A = multiply(P256, 7n, P256.G), B = multiply(P256, 11n, P256.G);
  expect(add(P256, A, B)).toEqual(addRaw(P256, A, B));
  expect(add(P256, A, INFINITY)).toEqual(A);
});
