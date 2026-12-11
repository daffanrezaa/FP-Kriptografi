import { TOY } from '@/lib/ecc/curves';
import { add, double, equals, listPoints, multiply, negate } from '@/lib/ecc/point';
import { isInfinity, type AffinePoint } from '@/lib/ecc/curve';
import { explainAddition, explainMultiply } from '@/lib/viz/steps';
import { lineLattice, linePieces, planePosition } from '@/lib/viz/layout';

const pts = listPoints(TOY);
const P = Number(TOY.p);

test('explainAddition result matches add() and the line hits P, Q and −R', () => {
  for (const [i, j] of [
    [0, 5],
    [3, 40],
    [10, 77],
    [12, 12],
  ] as const) {
    const A = pts[i]!,
      B = pts[j]!;
    const v = explainAddition(TOY, A, B);
    expect(equals(v.trace.result, i === j ? double(TOY, A) : add(TOY, A, B))).toBe(true);
    const lattice = lineLattice(P, Number(v.line!.m), Number(v.line!.nu));
    const third = v.trace.third as AffinePoint;
    for (const pt of [A, B, third]) expect(lattice.some(([x, y]) => x === Number(pt.x) && y === Number(pt.y))).toBe(true);
    expect(v.math.every((l) => !l.text.includes('NaN') && !l.text.includes('undefined'))).toBe(true);
  }
});

test('explainAddition of P and −P is vertical and gives O', () => {
  const A = pts[7]!;
  const v = explainAddition(TOY, A, negate(TOY, A));
  expect(v.line).toBeNull();
  expect(v.verticalX).toBe(A.x);
  expect(isInfinity(v.trace.result)).toBe(true);
});

test('explainMultiply replays double-and-add: multipliers track the bits of k', () => {
  for (const k of [1n, 2n, 77n, 102n]) {
    const { bits, additions, result } = explainMultiply(TOY, k, TOY.G);
    expect(bits).toBe(k.toString(2));
    expect(equals(result, multiply(TOY, k, TOY.G))).toBe(true);
    expect(additions.at(-1)?.after ?? 1n).toBe(k);
    expect(additions.filter((a) => a.op === 'double')).toHaveLength(bits.length - 1);
  }
});

test('linePieces stay inside the square and each wrap continues on the opposite edge', () => {
  for (const m of [0, 1, 5, 48, 80, 96]) {
    const pieces = linePieces(P, m, 13);
    for (const pc of pieces)
      for (const [x, y] of pc) {
        expect(x).toBeGreaterThanOrEqual(-1e-9);
        expect(x).toBeLessThanOrEqual(P + 1e-9);
        expect(y).toBeGreaterThanOrEqual(-1e-9);
        expect(y).toBeLessThanOrEqual(P + 1e-9);
      }
    for (let i = 1; i < pieces.length; i++) {
      const end = pieces[i - 1]!.at(-1)!,
        start = pieces[i]![0]!;
      // same point mod p: x continues, y jumps from one edge to the other
      expect(end[0]).toBeCloseTo(start[0], 6);
      expect(Math.abs(end[1] - start[1])).toBeCloseTo(P, 6);
    }
  }
});

test('planePosition centres the grid and lifts towards the camera', () => {
  expect(planePosition(P / 2, P / 2, P)).toEqual([0, 0, 0]);
  expect(planePosition(0, 0, P, 0.3)[2]).toBe(0.3);
});
