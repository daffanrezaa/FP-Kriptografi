import { TOY, P256 } from '@/lib/ecc/curves';
import { bytesToHex } from '@/lib/ecc/encoding';
import { expandMessageXmd, hashToScalar, sha256 } from '@/lib/ecc/hash';

const enc = (s: string) => new TextEncoder().encode(s);
const RFC_DST = 'QUUX-V01-CS02-with-expander-SHA256-128';

// RFC 9380 Appendix K.1, expand_message_xmd(SHA-256), copied from the RFC text.
const VECTORS: [string, number, string][] = [
  ['', 32, '68a985b87eb6b46952128911f2a4412bbc302a9d759667f87f7a21d803f07235'],
  ['abc', 32, 'd8ccab23b5985ccea865c6c97b6e5b8350e794e603b4b97902f53a8a0d605615'],
  ['abcdef0123456789', 32, 'eff31487c770a893cfb36f912fbfcbff40d5661771ca4b2cb4eafe524333f5c1'],
  ['q128_' + 'q'.repeat(128), 32, 'b23a1d2b4d97b2ef7785562a7e8bac7eed54ed6e97e29aa51bfe3f12ddad1ff9'],
  ['', 128, 'af84c27ccfd45d41914fdff5df25293e221afc53d8ad2ac06d5e3e29485dadbee0d121587713a3e0dd4d5e69e93eb7cd4f5df4cd103e188cf60cb02edc3edf18eda8576c412b18ffb658e3dd6ec849469b979d444cf7b26911a08e63cf31f9dcc541708d3491184472c2c29bb749d4286b004ceb5ee6b9a7fa5b646c993f0ced'],
  ['abc', 128, 'abba86a6129e366fc877aab32fc4ffc70120d8996c88aee2fe4b32d6c7b6437a647e6c3163d40b76a73cf6a5674ef1d890f95b664ee0afa5359a5c4e07985635bbecbac65d747d3d2da7ec2b8221b17b0ca9dc8a1ac1c07ea6a1e60583e2cb00058e77b7b72a298425cd1b941ad4ec65e8afc50303a22c0f99b0509b4c895f40'],
  ['abcdef0123456789', 128, 'ef904a29bffc4cf9ee82832451c946ac3c8f8058ae97d8d629831a74c6572bd9ebd0df635cd1f208e2038e760c4994984ce73f0d55ea9f22af83ba4734569d4bc95e18350f740c07eef653cbb9f87910d833751825f0ebefa1abe5420bb52be14cf489b37fe1a72f7de2d10be453b2c9d9eb20c7e3f6edc5a60629178d9478df'],
];

test.each(VECTORS)('RFC 9380 K.1 xmd msg=%j len=%i', (msg, len, hex) => {
  expect(bytesToHex(expandMessageXmd(enc(msg), enc(RFC_DST), len))).toBe(hex);
});

test('sha256 of empty input', () => {
  expect(bytesToHex(sha256(new Uint8Array()))).toBe(
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
});

test('hashToScalar is in [0,n) and deterministic', () => {
  const m = enc('x');
  expect(hashToScalar(TOY, 'EDOM-test-dst-0001', m)).toBe(hashToScalar(TOY, 'EDOM-test-dst-0001', m));
  expect(hashToScalar(TOY, 'EDOM-test-dst-0001', m) < TOY.n).toBe(true);
  expect(hashToScalar(P256, 'EDOM-test-dst-0001', m) < P256.n).toBe(true);
  expect(hashToScalar(TOY, 'EDOM-test-dst-0001', m)).not.toBe(hashToScalar(TOY, 'EDOM-test-dst-0002', m));
});

test('xmd rejects DST > 255 bytes and len > 255*32', () => {
  expect(() => expandMessageXmd(enc('x'), new Uint8Array(256), 32)).toThrow();
  expect(() => expandMessageXmd(enc('x'), enc('dst'), 255 * 32 + 1)).toThrow();
  expect(() => expandMessageXmd(enc('x'), enc('dst'), 0)).toThrow();
});
