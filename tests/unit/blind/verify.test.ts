import { TOY, P256 } from '@/lib/ecc/curves';
import { type AffinePoint, type Curve } from '@/lib/ecc/curve';
import { multiply } from '@/lib/ecc/point';
import { mod } from '@/lib/ecc/field';
import { randomBytes, randomScalar } from '@/lib/ecc/random';
import { toBase64Url, concatBytes, encodeScalar } from '@/lib/ecc/encoding';
import {
  decodeToken,
  encodeToken,
  nullifierOf,
  tokenBytes,
  type Token,
} from '@/lib/blind/token';
import { challenge, challengeDst, verifyEquation, verifyToken } from '@/lib/blind/verify';
import { generateKeyPair, signerCommit, signerRespond, type KeyPair } from '@/lib/blind/signer';

const newRandom32 = () => randomBytes(32);

/** Ordinary (non-blind) Schnorr signature, used as a fixture for the verifier. */
function plainSign(c: Curve, kp: KeyPair, m: Uint8Array): Token {
  const r = randomScalar(c);
  const R = multiply(c, r, c.G) as AffinePoint;
  const cp = challenge(c, R, kp.X, m);
  return { m, c: cp, s: mod(r + cp * kp.x, c.n) };
}

test.each([TOY, P256])('valid plain Schnorr token verifies on %s', (c) => {
  const kp = generateKeyPair(c);
  expect(verifyToken(c, kp.X, plainSign(c, kp, newRandom32())).ok).toBe(true);
});

test('token sizes', () => {
  expect(tokenBytes(TOY)).toBe(34);
  expect(tokenBytes(P256)).toBe(96);
});

test('encodeToken/decodeToken round-trip; P256 base64url length 128', () => {
  for (const c of [TOY, P256]) {
    const t = plainSign(c, generateKeyPair(c), newRandom32());
    const s = encodeToken(c, t);
    expect(decodeToken(c, s)).toEqual(t);
    if (c === P256) expect(s).toHaveLength(128);
  }
  expect(() => decodeToken(TOY, toBase64Url(new Uint8Array(33)))).toThrowError(
    expect.objectContaining({ code: 'BAD_LENGTH' }),
  );
});

test('tampered m / c / s fails with CHALLENGE_MISMATCH', () => {
  const c = P256;
  const kp = generateKeyPair(c);
  const t = plainSign(c, kp, newRandom32());
  const badM = Uint8Array.from(t.m);
  badM[0] = badM[0]! ^ 1;
  const cases: Token[] = [
    { ...t, m: badM },
    { ...t, c: mod(t.c + 1n, c.n) },
    { ...t, s: mod(t.s + 1n, c.n) },
  ];
  for (const bad of cases) expect(verifyToken(c, kp.X, bad)).toEqual({ ok: false, reason: 'CHALLENGE_MISMATCH' });
});

test('wrong public key fails; wrong message length is rejected', () => {
  const kp = generateKeyPair(P256);
  const t = plainSign(P256, kp, newRandom32());
  expect(verifyToken(P256, generateKeyPair(P256).X, t).ok).toBe(false);
  expect(verifyToken(P256, kp.X, { ...t, m: new Uint8Array(31) })).toEqual({
    ok: false,
    reason: 'BAD_MESSAGE_LENGTH',
  });
});

test('s = 0 is accepted when mathematically valid (TOY)', () => {
  const kp = generateKeyPair(TOY);
  for (let i = 0; i < 100_000; i++) {
    const t = plainSign(TOY, kp, newRandom32());
    if (t.s === 0n) {
      expect(verifyToken(TOY, kp.X, t).ok).toBe(true);
      return;
    }
  }
  throw new Error('no s=0 fixture found');
});

test('decodeToken rejects s >= n with NON_CANONICAL; verifyToken rejects out-of-range scalars', () => {
  const m = newRandom32();
  const raw = concatBytes(m, encodeScalar(TOY, 1n), new Uint8Array([103]));
  expect(() => decodeToken(TOY, toBase64Url(raw))).toThrowError(expect.objectContaining({ code: 'NON_CANONICAL' }));
  const kp = generateKeyPair(TOY);
  expect(verifyToken(TOY, kp.X, { m, c: 1n, s: TOY.n })).toEqual({ ok: false, reason: 'SCALAR_RANGE' });
  expect(verifyToken(TOY, kp.X, { m, c: TOY.n, s: 1n })).toEqual({ ok: false, reason: 'SCALAR_RANGE' });
});

test('verifyEquation exposes s\'G and R\' + c\'X', () => {
  const kp = generateKeyPair(P256);
  const t = plainSign(P256, kp, newRandom32());
  const v = verifyToken(P256, kp.X, t);
  if (!v.ok) throw new Error('should verify');
  const eq = verifyEquation(P256, kp.X, v.Rp, t);
  expect(eq.ok).toBe(true);
  expect(eq.left).toEqual(eq.right);
  expect(verifyEquation(P256, kp.X, v.Rp, { ...t, s: mod(t.s + 1n, P256.n) }).ok).toBe(false);
});

test('signerRespond rejects c = 0 and c >= n with SCALAR_RANGE; s = k + c·x', () => {
  const kp = generateKeyPair(TOY);
  const { k } = signerCommit(TOY);
  for (const bad of [0n, TOY.n, TOY.n + 5n])
    expect(() => signerRespond(TOY, k, kp.x, bad)).toThrowError(expect.objectContaining({ code: 'SCALAR_RANGE' }));
  expect(signerRespond(TOY, k, kp.x, 7n)).toBe(mod(k + 7n * kp.x, TOY.n));
});

test('nullifierOf is 64 hex chars and depends only on m', () => {
  const m = newRandom32();
  expect(nullifierOf(m)).toMatch(/^[0-9a-f]{64}$/);
  expect(nullifierOf(m)).toBe(nullifierOf(Uint8Array.from(m)));
  expect(nullifierOf(m)).not.toBe(nullifierOf(newRandom32()));
});

test('challengeDst', () => {
  expect(challengeDst(TOY)).toBe('EDOM-BlindSchnorr-V1-TOY97-SHA256');
  expect(challengeDst(P256)).toBe('EDOM-BlindSchnorr-V1-P256-SHA256');
});
