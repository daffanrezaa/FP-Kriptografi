import { sha256 as nobleSha256 } from '@noble/hashes/sha2.js';
import type { Curve } from './curve';
import { concatBytes, i2osp, os2ip } from './encoding';
import { mod } from './field';

export function sha256(msg: Uint8Array): Uint8Array {
  return nobleSha256(msg);
}

const B_IN_BYTES = 32; // SHA-256 output
const R_IN_BYTES = 64; // SHA-256 block size

/**
 * expand_message_xmd with SHA-256 (RFC 9380 §5.3.1):
 *   b_0 = H(Z_pad || msg || I2OSP(len,2) || 0x00 || DST')      DST' = DST || I2OSP(|DST|,1)
 *   b_1 = H(b_0 || 0x01 || DST')
 *   b_i = H((b_0 xor b_{i-1}) || I2OSP(i,1) || DST')
 * output = first lenInBytes bytes of b_1 || ... || b_ell.
 */
export function expandMessageXmd(msg: Uint8Array, dst: Uint8Array, lenInBytes: number): Uint8Array {
  const ell = Math.ceil(lenInBytes / B_IN_BYTES);
  if (lenInBytes < 1 || ell > 255) throw new RangeError('lenInBytes out of range');
  if (dst.length > 255) throw new RangeError('DST longer than 255 bytes');
  const dstPrime = concatBytes(dst, Uint8Array.of(dst.length));
  const b0 = sha256(
    concatBytes(new Uint8Array(R_IN_BYTES), msg, i2osp(BigInt(lenInBytes), 2), Uint8Array.of(0), dstPrime),
  );
  const blocks: Uint8Array[] = [sha256(concatBytes(b0, Uint8Array.of(1), dstPrime))];
  for (let i = 2; i <= ell; i++) {
    const prev = blocks[i - 2]!;
    const mixed = b0.map((v, j) => v ^ prev[j]!);
    blocks.push(sha256(concatBytes(mixed, Uint8Array.of(i), dstPrime)));
  }
  return concatBytes(...blocks).subarray(0, lenInBytes);
}

/** 48 bytes (>= 128 bits more than n needs) make the final `mod n` bias negligible. */
export const HASH_TO_SCALAR_L = 48;

/** hash_to_scalar = os2ip(expand_message_xmd(msg, dst, 48)) mod n. */
export function hashToScalar(c: Curve, dst: string, msg: Uint8Array): bigint {
  const uniform = expandMessageXmd(msg, new TextEncoder().encode(dst), HASH_TO_SCALAR_L);
  return mod(os2ip(uniform), c.n);
}
