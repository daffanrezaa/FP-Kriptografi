import { CryptoError } from '../errors';
import type { Curve } from '../ecc/curve';
import {
  bytesToHex,
  concatBytes,
  decodeScalar,
  encodeScalar,
  fromBase64Url,
  toBase64Url,
} from '../ecc/encoding';
import { expandMessageXmd } from '../ecc/hash';

export const MESSAGE_BYTES = 32;

/** Unblinded signature (m, c', s') on message m. */
export interface Token {
  readonly m: Uint8Array;
  readonly c: bigint;
  readonly s: bigint;
}

/** m (32 B) || c' || s' : TOY 34 B, P-256 96 B. */
export function tokenBytes(c: Curve): number {
  return MESSAGE_BYTES + 2 * c.scalarBytes;
}

export function encodeToken(c: Curve, t: Token): string {
  return toBase64Url(concatBytes(t.m, encodeScalar(c, t.c), encodeScalar(c, t.s)));
}

/** Throws BAD_BASE64, BAD_LENGTH or NON_CANONICAL (scalar >= n). */
export function decodeToken(c: Curve, b64: string): Token {
  const raw = fromBase64Url(b64);
  if (raw.length !== tokenBytes(c)) throw new CryptoError('BAD_LENGTH');
  const sb = c.scalarBytes;
  return {
    m: raw.slice(0, MESSAGE_BYTES),
    c: decodeScalar(c, raw.slice(MESSAGE_BYTES, MESSAGE_BYTES + sb)),
    s: decodeScalar(c, raw.slice(MESSAGE_BYTES + sb)),
  };
}

export const NULLIFIER_DST = 'EDOM-Nullifier-V1-SHA256';

/** Double-spend tag: hex(expand_message_xmd(m, NULLIFIER_DST, 32)). Depends only on m. */
export function nullifierOf(m: Uint8Array): string {
  return bytesToHex(expandMessageXmd(m, new TextEncoder().encode(NULLIFIER_DST), 32));
}
