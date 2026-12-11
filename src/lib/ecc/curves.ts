import type { Curve, CurveId } from './curve';

/** Teaching curve y² = x³ + 10 over GF(97): 103 points (incl. O), prime order, so every point generates. */
export const TOY: Curve = {
  id: 'toy',
  label: 'TOY (p = 97)',
  dstTag: 'TOY97',
  p: 97n,
  a: 0n,
  b: 10n,
  n: 103n,
  h: 1n,
  G: { x: 1n, y: 37n },
  fieldBytes: 1,
  scalarBytes: 1,
};

/** NIST P-256 / secp256r1 (SEC 2, FIPS 186-5). */
export const P256: Curve = {
  id: 'p256',
  label: 'P-256',
  dstTag: 'P256',
  p: 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn,
  a: 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn,
  b: 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn,
  n: 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n,
  h: 1n,
  G: {
    x: 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
    y: 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n,
  },
  fieldBytes: 32,
  scalarBytes: 32,
};

export function getCurve(id: CurveId): Curve {
  return id === 'toy' ? TOY : P256;
}
