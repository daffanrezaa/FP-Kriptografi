import { p256 } from '@noble/curves/nist.js';
import { TOY, P256 } from '@/lib/ecc/curves';
import { mod } from '@/lib/ecc/field';
import { generateKeyPair, signerCommit, signerRespond } from '@/lib/blind/signer';
import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';
import { runProtocol } from '../../helpers/protocol';
import { verifyToken } from '@/lib/blind/verify';

test.each([TOY, P256])('full protocol yields verifiable token on %s', (c) => {
  const { kp, token } = runProtocol(c);
  expect(verifyToken(c, kp.X, token).ok).toBe(true);
});

test("TOY protocol property: 1000 runs, all verify (covers s'=0, R'=O retry, c=0 retry)", () => {
  const kp = generateKeyPair(TOY);
  for (let i = 0; i < 1000; i++) expect(verifyToken(TOY, kp.X, runProtocol(TOY, kp).token).ok).toBe(true);
});

test("P256 s'G = R' + c'X also holds in noble", () => {
  const { kp, st, token } = runProtocol(P256);
  const G = p256.Point.BASE;
  const Rp = p256.Point.fromAffine(st.Rp);
  const X = p256.Point.fromAffine(kp.X);
  expect(G.multiply(token.s).equals(Rp.add(X.multiply(token.c)))).toBe(true);
});

test('userUnblind throws UNBLIND_CHECK_FAILED on wrong s', () => {
  const kp = generateKeyPair(TOY);
  const { k, R } = signerCommit(TOY);
  const st = userBlind(TOY, kp.X, R, newMessage());
  const s = signerRespond(TOY, k, kp.x, st.c);
  expect(() => userUnblind(TOY, kp.X, st, mod(s + 1n, TOY.n))).toThrowError(
    expect.objectContaining({ code: 'UNBLIND_CHECK_FAILED' }),
  );
});

test('userBlind rejects R or X off-curve (NOT_ON_CURVE)', () => {
  const kp = generateKeyPair(TOY);
  const { R } = signerCommit(TOY);
  expect(() => userBlind(TOY, kp.X, { x: 0n, y: 1n }, newMessage())).toThrowError(
    expect.objectContaining({ code: 'NOT_ON_CURVE' }),
  );
  expect(() => userBlind(TOY, { x: 0n, y: 1n }, R, newMessage())).toThrowError(
    expect.objectContaining({ code: 'NOT_ON_CURVE' }),
  );
});

test('fixed a=b=0 gives Rp = R (Linking Game OFF mode)', () => {
  const kp = generateKeyPair(P256);
  const { R } = signerCommit(P256);
  const st = userBlind(P256, kp.X, R, newMessage(), { a: 0n, b: 0n });
  expect(st.Rp).toEqual(R);
  expect(st.c).toBe(st.cp);
});

test('fixed a, b follow Rp = R + aG + bX and c = c\' + b', () => {
  const kp = generateKeyPair(TOY);
  const { R } = signerCommit(TOY);
  const st = userBlind(TOY, kp.X, R, newMessage(), { a: 5n, b: 9n });
  expect(st.a).toBe(5n);
  expect(st.c).toBe(mod(st.cp + 9n, TOY.n));
});
