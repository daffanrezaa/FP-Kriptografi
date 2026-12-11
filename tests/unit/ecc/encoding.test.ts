import { p256 } from '@noble/curves/nist.js';
import { TOY, P256 } from '@/lib/ecc/curves';
import { INFINITY, type AffinePoint } from '@/lib/ecc/curve';
import { multiply } from '@/lib/ecc/point';
import { randomBytes, randomScalar } from '@/lib/ecc/random';
import {
  bytesToHex,
  concatBytes,
  decodePoint,
  decodeScalar,
  encodePoint,
  encodeScalar,
  fromBase64Url,
  hexToBytes,
  i2osp,
  os2ip,
  pointFromHex,
  pointHex,
  scalarFromHex,
  scalarHex,
  toBase64Url,
} from '@/lib/ecc/encoding';

test('point round-trip & matches noble compressed SEC1', () => {
  for (const k of [1n, 2n, 12345n, P256.n - 1n]) {
    const P = multiply(P256, k, P256.G) as AffinePoint;
    const ours = encodePoint(P256, P);
    expect(bytesToHex(ours)).toBe(bytesToHex(p256.Point.BASE.multiply(k).toBytes(true)));
    expect(decodePoint(P256, ours)).toEqual(P);
  }
});

test('TOY point encodes to 2 bytes and round-trips every multiple of G', () => {
  expect(encodePoint(TOY, TOY.G)).toHaveLength(2);
  for (let k = 1n; k < TOY.n; k++) {
    const P = multiply(TOY, k, TOY.G) as AffinePoint;
    expect(decodePoint(TOY, encodePoint(TOY, P))).toEqual(P);
  }
});

test.each([
  ['wrong length', new Uint8Array([2]), 'BAD_LENGTH'],
  ['bad prefix', new Uint8Array([4, 1]), 'BAD_PREFIX'],
  ['x >= p', new Uint8Array([2, 97]), 'NON_CANONICAL'],
  ['not on curve (x=0, 10 is non-residue)', new Uint8Array([2, 0]), 'NOT_ON_CURVE'],
])('decodePoint rejects %s', (_l, bytes, code) => {
  expect(() => decodePoint(TOY, bytes)).toThrowError(expect.objectContaining({ code }));
});

test('encodePoint(INFINITY) throws INFINITY', () => {
  expect(() => encodePoint(TOY, INFINITY)).toThrowError(expect.objectContaining({ code: 'INFINITY' }));
});

test('scalar encoding: fixed width, rejects >= n', () => {
  expect(encodeScalar(P256, 5n)).toHaveLength(32);
  expect(decodeScalar(TOY, encodeScalar(TOY, 102n))).toBe(102n);
  expect(() => decodeScalar(TOY, new Uint8Array([103]))).toThrowError(
    expect.objectContaining({ code: 'NON_CANONICAL' }),
  );
  expect(() => decodeScalar(TOY, new Uint8Array([1, 2]))).toThrowError(
    expect.objectContaining({ code: 'BAD_LENGTH' }),
  );
});

test('randomScalar stays in range and covers TOY range', () => {
  const seen = new Set<bigint>();
  for (let i = 0; i < 5000; i++) {
    const s = randomScalar(TOY);
    expect(s >= 1n && s < 103n).toBe(true);
    seen.add(s);
  }
  expect(seen.size).toBe(102);
  expect(randomScalar(TOY, 0n) < 103n).toBe(true);
  expect(randomBytes(16)).toHaveLength(16);
});

test('hex helpers', () => {
  expect(bytesToHex(new Uint8Array([0, 15, 255]))).toBe('000fff');
  expect(hexToBytes('000fFf')).toEqual(new Uint8Array([0, 15, 255]));
  for (const bad of ['0', 'zz']) {
    expect(() => hexToBytes(bad)).toThrowError(expect.objectContaining({ code: 'BAD_HEX' }));
  }
});

test('base64url round-trip has no padding', () => {
  for (const len of [0, 1, 2, 3, 34, 96]) {
    const b = randomBytes(len);
    const s = toBase64Url(b);
    expect(s).toMatch(/^[A-Za-z0-9_-]*$/);
    expect(fromBase64Url(s)).toEqual(b);
  }
  expect(toBase64Url(randomBytes(96))).toHaveLength(128);
  for (const bad of ['a', 'ab=c', 'a+b/']) {
    expect(() => fromBase64Url(bad)).toThrowError(expect.objectContaining({ code: 'BAD_BASE64' }));
  }
});

test('i2osp / os2ip / concatBytes', () => {
  expect(i2osp(258n, 3)).toEqual(new Uint8Array([0, 1, 2]));
  expect(os2ip(new Uint8Array([0, 1, 2]))).toBe(258n);
  expect(() => i2osp(256n, 1)).toThrowError(expect.objectContaining({ code: 'BAD_LENGTH' }));
  expect(concatBytes(new Uint8Array([1]), new Uint8Array([2, 3]))).toEqual(new Uint8Array([1, 2, 3]));
});

test('hex wrappers round-trip', () => {
  const P = multiply(TOY, 9n, TOY.G) as AffinePoint;
  expect(pointFromHex(TOY, pointHex(TOY, P))).toEqual(P);
  expect(scalarFromHex(P256, scalarHex(P256, 77n))).toBe(77n);
});
