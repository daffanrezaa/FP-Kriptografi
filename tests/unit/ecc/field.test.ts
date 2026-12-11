import fc from 'fast-check';
import { bitLength, mod, modInv, modPow, modSqrt } from '@/lib/ecc/field';

const P256_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;

test('mod is always non-negative', () => {
  expect(mod(-5n, 97n)).toBe(92n);
});
test('modInv(a)·a ≡ 1 for all a in GF(97)*', () => {
  for (let a = 1n; a < 97n; a++) expect(mod(a * modInv(a, 97n), 97n)).toBe(1n);
});
test('modInv(0) throws NOT_INVERTIBLE', () => {
  expect(() => modInv(0n, 97n)).toThrowError(expect.objectContaining({ code: 'NOT_INVERTIBLE' }));
});
test('modSqrt returns a root for every QR mod 97 and null for non-residues', () => {
  for (let a = 0n; a < 97n; a++) {
    const r = modSqrt(a, 97n);
    const isQR = a === 0n || modPow(a, 48n, 97n) === 1n;
    if (isQR) expect(mod(r! * r!, 97n)).toBe(a);
    else expect(r).toBeNull();
  }
});
test('modSqrt works on P-256 field (fast-check 100 runs)', () => {
  fc.assert(
    fc.property(fc.bigInt(1n, P256_P - 1n), (v) => {
      const r = modSqrt(mod(v * v, P256_P), P256_P)!;
      expect(mod(r * r, P256_P)).toBe(mod(v * v, P256_P));
    }),
    { numRuns: 100 },
  );
});
test('bitLength', () => {
  expect(bitLength(102n)).toBe(7);
  expect(bitLength(0n)).toBe(0);
});
