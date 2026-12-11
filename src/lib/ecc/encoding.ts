import { CryptoError } from '../errors';
import type { AffinePoint, Curve, Point } from './curve';
import { isInfinity } from './curve';
import { mod, modSqrt } from './field';

export function bytesToHex(b: Uint8Array): string {
  return Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(h: string): Uint8Array {
  if (h.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(h)) throw new CryptoError('BAD_HEX');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}

/** base64url without padding. */
export function toBase64Url(b: Uint8Array): string {
  let bin = '';
  for (const v of b) bin += String.fromCharCode(v);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new CryptoError('BAD_BASE64');
  const std = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(std), (ch) => ch.charCodeAt(0));
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** Integer to big-endian bytes of fixed length (RFC 8017 I2OSP). */
export function i2osp(v: bigint, len: number): Uint8Array {
  if (v < 0n || v >= 1n << BigInt(8 * len)) throw new CryptoError('BAD_LENGTH', 'integer too large');
  const out = new Uint8Array(len);
  for (let i = len - 1, x = v; i >= 0; i--, x >>= 8n) out[i] = Number(x & 0xffn);
  return out;
}

/** Big-endian bytes to integer (RFC 8017 OS2IP). */
export function os2ip(b: Uint8Array): bigint {
  let v = 0n;
  for (const byte of b) v = (v << 8n) | BigInt(byte);
  return v;
}

/** SEC1 compressed point: 0x02/0x03 (parity of y) || x. */
export function encodePoint(c: Curve, P: Point): Uint8Array {
  if (isInfinity(P)) throw new CryptoError('INFINITY');
  return concatBytes(Uint8Array.of(P.y & 1n ? 3 : 2), i2osp(P.x, c.fieldBytes));
}

/** Inverse of encodePoint: y = sqrt(x³ + ax + b), choosing the root with the encoded parity. */
export function decodePoint(c: Curve, bytes: Uint8Array): AffinePoint {
  if (bytes.length !== 1 + c.fieldBytes) throw new CryptoError('BAD_LENGTH');
  const prefix = bytes[0]!;
  if (prefix !== 2 && prefix !== 3) throw new CryptoError('BAD_PREFIX');
  const x = os2ip(bytes.subarray(1));
  if (x >= c.p) throw new CryptoError('NON_CANONICAL');
  let y = modSqrt(mod(x * x * x + c.a * x + c.b, c.p), c.p);
  if (y === null) throw new CryptoError('NOT_ON_CURVE');
  if (Number(y & 1n) !== prefix - 2) y = mod(-y, c.p);
  if (Number(y & 1n) !== prefix - 2) throw new CryptoError('NOT_ON_CURVE'); // y = 0 has even parity only
  return { x, y };
}

export function encodeScalar(c: Curve, s: bigint): Uint8Array {
  if (s < 0n || s >= c.n) throw new CryptoError('SCALAR_RANGE');
  return i2osp(s, c.scalarBytes);
}

export function decodeScalar(c: Curve, bytes: Uint8Array): bigint {
  if (bytes.length !== c.scalarBytes) throw new CryptoError('BAD_LENGTH');
  const s = os2ip(bytes);
  if (s >= c.n) throw new CryptoError('NON_CANONICAL');
  return s;
}

export const pointHex = (c: Curve, P: Point): string => bytesToHex(encodePoint(c, P));
export const scalarHex = (c: Curve, s: bigint): string => bytesToHex(encodeScalar(c, s));
export const pointFromHex = (c: Curve, h: string): AffinePoint => decodePoint(c, hexToBytes(h));
export const scalarFromHex = (c: Curve, h: string): bigint => decodeScalar(c, hexToBytes(h));
