import { describe, expect, test } from 'vitest';
import { bruteForceDlog, forgeToken, rhoEstimate } from '@/lib/attacks/bruteforce';
import { recoverKeyFromNonceReuse } from '@/lib/attacks/nonceReuse';
import { generateKeyPair, signerCommit, signerRespond } from '@/lib/blind/signer';
import { verifyToken } from '@/lib/blind/verify';
import { P256, TOY } from '@/lib/ecc/curves';

describe('ECC attack modules', () => {
  test('bruteForceDlog recovers secret x on TOY and forged token passes verifyToken', () => {
    const kp = generateKeyPair(TOY);
    const res = bruteForceDlog(TOY, kp.X);
    expect(res.x).toBe(kp.x);
    expect(res.tries).toBeGreaterThan(0);
    expect(res.tries).toBeLessThan(Number(TOY.n));
    const forged = forgeToken(TOY, res.x);
    expect(verifyToken(TOY, kp.X, forged).ok).toBe(true);
  });

  test('bruteForceDlog refuses P-256 and rhoEstimate is ~128 bits', () => {
    const kp = generateKeyPair(P256);
    expect(() => bruteForceDlog(P256, kp.X)).toThrowError(expect.objectContaining({ code: 'SCALAR_RANGE' }));
    const est = rhoEstimate(P256, 1e9);
    expect(est.log2Ops).toBeGreaterThan(127);
    expect(est.log2Ops).toBeLessThan(129);
  });

  test('recoverKeyFromNonceReuse extracts exact x and k on TOY and P-256', () => {
    for (const curve of [TOY, P256]) {
      const kp = generateKeyPair(curve);
      const { k } = signerCommit(curve);
      const c1 = 7n;
      const c2 = 19n;
      const s1 = signerRespond(curve, k, kp.x, c1);
      const s2 = signerRespond(curve, k, kp.x, c2);
      const recovered = recoverKeyFromNonceReuse(curve, c1, s1, c2, s2);
      expect(recovered.x).toBe(kp.x);
      expect(recovered.k).toBe(k);
    }
  });
});
