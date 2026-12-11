import { TOY } from '@/lib/ecc/curves';
import { add, equals, multiply } from '@/lib/ecc/point';
import { mod } from '@/lib/ecc/field';
import { generateKeyPair } from '@/lib/blind/signer';
import { runProtocol } from '../../helpers/protocol';

test('every server view is consistent with every token (information-theoretic unlinkability)', () => {
  const kp = generateKeyPair(TOY);
  const runs = Array.from({ length: 5 }, () => runProtocol(TOY, kp));
  for (const view of runs)
    for (const { token, st } of runs) {
      // For view (R, c, s) and token (c', s'), blinding factors a = s'-s, b = c-c' always exist
      // and reproduce R' = R + aG + bX, so the server cannot tell which session made which token.
      const a = mod(token.s - view.s, TOY.n);
      const b = mod(view.st.c - token.c, TOY.n);
      const Rp = add(TOY, add(TOY, view.R, multiply(TOY, a, TOY.G)), multiply(TOY, b, kp.X));
      expect(equals(Rp, st.Rp)).toBe(true);
    }
});
