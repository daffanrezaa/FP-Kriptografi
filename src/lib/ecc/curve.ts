export type CurveId = 'toy' | 'p256';

export interface AffinePoint {
  readonly x: bigint;
  readonly y: bigint;
}

/** The point at infinity O, the group identity. */
export const INFINITY: { readonly infinity: true } = { infinity: true };
export type Point = AffinePoint | typeof INFINITY;

export function isInfinity(P: Point): P is typeof INFINITY {
  return 'infinity' in P;
}

/** Short Weierstrass curve y² = x³ + a·x + b over GF(p), base point G of prime order n. */
export interface Curve {
  readonly id: CurveId;
  readonly label: string;
  readonly dstTag: 'TOY97' | 'P256';
  readonly p: bigint;
  readonly a: bigint;
  readonly b: bigint;
  readonly n: bigint;
  readonly h: 1n;
  readonly G: AffinePoint;
  readonly fieldBytes: number;
  readonly scalarBytes: number;
}
