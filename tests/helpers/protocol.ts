import type { Curve } from '@/lib/ecc/curve';
import { generateKeyPair, signerCommit, signerRespond, type KeyPair } from '@/lib/blind/signer';
import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';

/** One honest run of the blind-signing protocol; exposes every intermediate value. */
export function runProtocol(c: Curve, kp: KeyPair = generateKeyPair(c)) {
  const { k, R } = signerCommit(c);
  const st = userBlind(c, kp.X, R, newMessage());
  const s = signerRespond(c, k, kp.x, st.c);
  return { kp, R, st, s, token: userUnblind(c, kp.X, st, s) };
}
