// @ts-nocheck
/* eslint-disable */
/**
 * KODE PENTING UNTUK VIDEO DEMO — semua dalam satu file, tinggal scroll.
 * Ini hanya salinan potongan kode (tidak dijalankan). Sumber asli dan nomor barisnya
 * tertulis di atas setiap bagian. Urutannya mengikuti docs/naskah-demo-kode.md.
 */


// ##############################################################################
// BAGIAN 1 — ORANG 1: KURVA ELIPTIK
// ##############################################################################

// ==============================================================================
// [1] Parameter kurva: kurva mainan (mod 97) dan NIST P-256
//     sumber: src/lib/ecc/curves.ts  (baris 3–34)
// ==============================================================================
/** Teaching curve y² = x³ + 10 over GF(97): 103 points (incl. O), prime order, so every point generates. */
export const TOY: Curve = {
  id: 'toy',
  label: 'TOY (p = 97)',
  dstTag: 'TOY97',
  p: 97n,
  a: 0n,
  b: 10n,
  n: 103n,
  h: 1n,
  G: { x: 1n, y: 37n },
  fieldBytes: 1,
  scalarBytes: 1,
};

/** NIST P-256 / secp256r1 (SEC 2, FIPS 186-5). */
export const P256: Curve = {
  id: 'p256',
  label: 'P-256',
  dstTag: 'P256',
  p: 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn,
  a: 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn,
  b: 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn,
  n: 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n,
  h: 1n,
  G: {
    x: 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
    y: 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n,
  },
  fieldBytes: 32,
  scalarBytes: 32,
};

// ==============================================================================
// [2] Invers modular (Euclid diperluas), dipakai untuk "pembagian" di rumus kurva
//     sumber: src/lib/ecc/field.ts  (baris 9–20)
// ==============================================================================
/** Modular inverse via extended Euclid: finds u with a·u ≡ 1 (mod m). */
export function modInv(a: bigint, m: bigint): bigint {
  let [r0, r1] = [m, mod(a, m)];
  let [t0, t1] = [0n, 1n];
  while (r1 !== 0n) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  if (r0 !== 1n) throw new CryptoError('NOT_INVERTIBLE', 'value has no inverse');
  return mod(t0, m);
}

// ==============================================================================
// [3] Penjumlahan titik: gradien m = (yq - yp) / (xq - xp)
//     sumber: src/lib/ecc/point.ts  (baris 49–56)
// ==============================================================================
/** Addition: m = (yq - yp) / (xq - xp); P = -Q gives O; P = Q falls back to doubling. */
export function addRaw(c: Curve, P: Point, Q: Point): Point {
  if (isInfinity(P)) return Q;
  if (isInfinity(Q)) return P;
  if (P.x === Q.x) return P.y === Q.y ? double(c, P) : INFINITY;
  const m = mod((Q.y - P.y) * modInv(Q.x - P.x, c.p), c.p);
  return finish(c, m, P, Q);
}

// ==============================================================================
// [4] Penggandaan titik: gradien garis singgung m = (3x² + a) / (2y)
//     sumber: src/lib/ecc/point.ts  (baris 28–33)
// ==============================================================================
/** Doubling: m = (3xp² + a) / (2yp). yp = 0 means the tangent is vertical, so 2P = O. */
export function double(c: Curve, P: Point): Point {
  if (isInfinity(P) || P.y === 0n) return INFINITY;
  const m = mod((3n * P.x * P.x + c.a) * modInv(2n * P.y, c.p), c.p);
  return finish(c, m, P, P);
}

// ==============================================================================
// [5] Langkah akhir add & double: hitung titik hasil (xr, yr)
//     sumber: src/lib/ecc/point.ts  (baris 22–26)
// ==============================================================================
/** Third step shared by add and double: xr = m² - xp - xq, yr = m(xp - xr) - yp (mod p). */
function finish(c: Curve, m: bigint, P: AffinePoint, Q: AffinePoint): AffinePoint {
  const xr = mod(m * m - P.x - Q.x, c.p);
  return { x: xr, y: mod(m * (P.x - xr) - P.y, c.p) };
}

// ==============================================================================
// [6] Perkalian skalar k·P dengan double-and-add
//     sumber: src/lib/ecc/point.ts  (baris 58–101)
// ==============================================================================
/** Bits of k, most significant first. */
function bitsMsb(k: bigint): number[] {
  return k.toString(2).split('').map(Number);
}

/** k·P with k reduced mod n (k = 0 gives O): noble on P-256, double-and-add otherwise. */
export function multiply(c: Curve, k: bigint, P: Point): Point {
  if (c.id !== 'p256') return multiplyRaw(c, k, P);
  const kk = mod(k, c.n);
  return kk === 0n || isInfinity(P) ? INFINITY : fromNoble(toNoble(P).multiply(kk));
}

/** k·P by our own double-and-add, MSB-first (any curve; used by the traces and cross-checks). */
export function multiplyRaw(c: Curve, k: bigint, P: Point): Point {
  return multiplyTrace(c, k, P).result;
}

export interface MulStep {
  bit: 0 | 1;
  op: 'double' | 'add';
  acc: Point;
}

/**
 * Same as multiply but records each step. The accumulator starts as P for the
 * top bit; every following bit does one `double`, plus one `add` if the bit is 1.
 * `acc` is the accumulator after the step.
 */
export function multiplyTrace(c: Curve, k: bigint, P: Point): { result: Point; steps: MulStep[] } {
  const kr = mod(k, c.n);
  if (kr === 0n || isInfinity(P)) return { result: INFINITY, steps: [] };
  const steps: MulStep[] = [];
  let acc: Point = P;
  for (const b of bitsMsb(kr).slice(1)) {
    const bit = b as 0 | 1;
    acc = double(c, acc);
    steps.push({ bit, op: 'double', acc });
    if (bit === 1) {
      acc = addRaw(c, acc, P);
      steps.push({ bit, op: 'add', acc });
    }
  }
  return { result: acc, steps };
}

// ==============================================================================
// [7] P-256 lewat @noble/curves (cepat, constant-time), kurva mainan pakai rumus sendiri
//     sumber: src/lib/ecc/point.ts  (baris 35–47)
// ==============================================================================
/**
 * P-256 group operations go through @noble/curves (audited, constant-time scalar multiplication),
 * because they touch the server's secret x and nonce k. The TOY curve keeps the hand-written
 * formulas below, which the visualizations trace step by step; tests cross-check both.
 */
type NoblePoint = InstanceType<typeof p256.Point>;
const toNoble = (P: Point): NoblePoint => (isInfinity(P) ? p256.Point.ZERO : p256.Point.fromAffine(P));
const fromNoble = (P: NoblePoint): Point => (P.is0() ? INFINITY : P.toAffine());

/** P + Q: noble for P-256, the textbook formulas otherwise. */
export function add(c: Curve, P: Point, Q: Point): Point {
  return c.id === 'p256' ? fromNoble(toNoble(P).add(toNoble(Q))) : addRaw(c, P, Q);
}


// ##############################################################################
// BAGIAN 2 — ORANG 2: PROTOKOL BLIND SCHNORR
// ##############################################################################

// ==============================================================================
// [8] Server (penanda tangan): kunci x, X = xG; ronde 1 R = kG; ronde 2 s = k + c·x
//     sumber: src/lib/blind/signer.ts  (baris 9–28)
// ==============================================================================
  readonly X: AffinePoint;
}

/** Secret x uniform in [1, n-1], public X = xG. */
export function generateKeyPair(c: Curve): KeyPair {
  const x = randomScalar(c);
  return { x, X: multiply(c, x, c.G) as AffinePoint };
}

/** Round 1: fresh nonce k in [1, n-1] and commitment R = kG. k must be erased after signing. */
export function signerCommit(c: Curve): { k: bigint; R: AffinePoint } {
  const k = randomScalar(c);
  return { k, R: multiply(c, k, c.G) as AffinePoint };
}

/** Round 2: s = k + c·x mod n. Rejects a blinded challenge outside [1, n-1]. */
export function signerRespond(c: Curve, k: bigint, x: bigint, cBlind: bigint): bigint {
  if (cBlind < 1n || cBlind >= c.n) throw new CryptoError('SCALAR_RANGE', 'challenge out of range');
  return mod(k + cBlind * x, c.n);
}

// ==============================================================================
// [9] Mahasiswa (di browser): menyamarkan dengan a, b → kirim c = c' + b
//     sumber: src/lib/blind/user.ts  (baris 24–49)
// ==============================================================================
/**
 * Blind: pick a, b in [0, n-1]; R' = R + aG + bX; c' = H(R', X, m); send c = c' + b.
 * Retries with fresh a, b when R' = O or c = 0 (about 1% each on TOY).
 * `fixed` (tests, Linking Game "blinding OFF") cannot retry, so it throws instead.
 */
export function userBlind(
  curve: Curve,
  X: AffinePoint,
  R: AffinePoint,
  m: Uint8Array,
  fixed?: { a: bigint; b: bigint },
): BlindingState {
  if (!isOnCurve(curve, R) || !isOnCurve(curve, X)) throw new CryptoError('NOT_ON_CURVE');
  for (;;) {
    const a = fixed ? fixed.a : randomScalar(curve, 0n);
    const b = fixed ? fixed.b : randomScalar(curve, 0n);
    const Rp = add(curve, add(curve, R, multiply(curve, a, curve.G)), multiply(curve, b, X));
    const cp = isInfinity(Rp) ? 0n : challenge(curve, Rp, X, m);
    const c = mod(cp + b, curve.n);
    if (isInfinity(Rp) || c === 0n) {
      if (fixed) throw new CryptoError(isInfinity(Rp) ? 'INFINITY' : 'SCALAR_RANGE', 'fixed blinding unusable');
      continue;
    }
    return { m, a, b, R, Rp, cp, c };
  }
}

// ==============================================================================
// [10] Mahasiswa: membuka samaran s' = s + a, lalu cek s'G = R' + c'X
//     sumber: src/lib/blind/user.ts  (baris 51–58)
// ==============================================================================
/** Unblind: s' = s + a, then check s'G = R' + c'X before accepting the token. */
export function userUnblind(curve: Curve, X: AffinePoint, st: BlindingState, s: bigint): Token {
  const sp = mod(s + st.a, curve.n);
  const left = multiply(curve, sp, curve.G);
  const right = add(curve, st.Rp, multiply(curve, st.cp, X));
  if (!equals(left, right)) throw new CryptoError('UNBLIND_CHECK_FAILED');
  return { m: st.m, c: st.cp, s: sp };
}

// ==============================================================================
// [11] Verifikasi token: R' = s'G - c'X, cocokkan c' = H(R', X, m)
//     sumber: src/lib/blind/verify.ts  (baris 12–31)
// ==============================================================================
/** c' = H(R' || X || m), hashed to a scalar mod n with a curve-specific DST. */
export function challenge(c: Curve, Rp: AffinePoint, X: AffinePoint, m: Uint8Array): bigint {
  return hashToScalar(c, challengeDst(c), concatBytes(encodePoint(c, Rp), encodePoint(c, X), m));
}

export type VerifyFailure = 'BAD_MESSAGE_LENGTH' | 'SCALAR_RANGE' | 'R_INFINITY' | 'CHALLENGE_MISMATCH';
export type VerifyResult = { ok: true; Rp: AffinePoint } | { ok: false; reason: VerifyFailure };

/**
 * Verify (m, c', s') under public key X: recompute R' = s'G - c'X, then require
 * R' != O and c' = H(R', X, m). c', s' in [0, n-1] (s' = 0 is valid, ~1% on TOY).
 */
export function verifyToken(c: Curve, X: AffinePoint, t: Token): VerifyResult {
  if (t.m.length !== MESSAGE_BYTES) return { ok: false, reason: 'BAD_MESSAGE_LENGTH' };
  if (t.c < 0n || t.c >= c.n || t.s < 0n || t.s >= c.n) return { ok: false, reason: 'SCALAR_RANGE' };
  const Rp = add(c, multiply(c, t.s, c.G), negate(c, multiply(c, t.c, X)));
  if (isInfinity(Rp)) return { ok: false, reason: 'R_INFINITY' };
  if (challenge(c, Rp, X, t.m) !== t.c) return { ok: false, reason: 'CHALLENGE_MISMATCH' };
  return { ok: true, Rp };
}

// ==============================================================================
// [12] Server ronde 1: cek kuota NRP, satu sesi terbuka (anti-ROS), simpan k
//     sumber: src/server/issuance.ts  (baris 30–76)
// ==============================================================================
/**
 * Round 1. One BEGIN IMMEDIATE transaction: expire stale sessions (erasing k), enforce the
 * per-(NRP, period) quota, enforce one open session per key when serializing (ROS mitigation),
 * then commit a fresh nonce k (stored only until sign/expire).
 */
export function openSession(p: { key: KeyRecord; userId: number | null; now?: number }): OpenedSession {
  const { key, userId } = p;
  const now = p.now ?? Date.now();
  const db = getDb();
  return db
    .transaction((): OpenedSession => {
      db.prepare("UPDATE signing_session SET status = 'expired', k_hex = NULL WHERE status = 'open' AND expires_at < ?").run(now);

      if (key.periodKind === 'real') {
        if (userId === null) throw new ApiError(401, 'UNAUTHENTICATED', 'Login diperlukan');
        const done = db.prepare("SELECT 1 FROM issuance WHERE user_id = ? AND period_id = ? AND status = 'issued'").get(userId, key.periodId);
        if (done) throw new ApiError(409, 'ALREADY_ISSUED', 'Token periode ini sudah pernah diterbitkan');
      } else if (userId !== null) {
        throw new ApiError(400, 'BAD_REQUEST', 'lab sessions are anonymous');
      }

      if (isSerialized(key)) {
        const open = db.prepare("SELECT MAX(expires_at) AS until FROM signing_session WHERE key_id = ? AND status = 'open'").get(key.id) as {
          until: number | null;
        };
        if (open.until !== null) {
          const retry = Math.max(1, Math.ceil((open.until - now) / 1000));
          throw new ApiError(409, 'SESSION_BUSY', 'Ada sesi penandatanganan lain yang sedang terbuka', { 'Retry-After': String(retry) });
        }
      }

      const { k, R } = signerCommit(key.curve);
      const id = toBase64Url(randomBytes(16));
      const expiresAt = now + SESSION_TTL_MS;
      db.prepare(
        "INSERT INTO signing_session (id, key_id, user_id, status, r_hex, k_hex, opened_at, expires_at) VALUES (?, ?, ?, 'open', ?, ?, ?, ?)",
      ).run(id, key.id, userId, pointHex(key.curve, R), scalarHex(key.curve, k), now, expiresAt);
      if (key.periodKind === 'real') {
        db.prepare(
          `INSERT INTO issuance (user_id, period_id, session_id, status) VALUES (?, ?, ?, 'pending')
           ON CONFLICT (user_id, period_id) DO UPDATE SET session_id = excluded.session_id`,
        ).run(userId, key.periodId, id);
      }
      return { sessionId: id, curve: key.curve.id, R, expiresAt };
    })
    .immediate();
}

// ==============================================================================
// [13] Server ronde 2: hitung s, lalu k langsung dihapus (k_hex = NULL)
//     sumber: src/server/issuance.ts  (baris 89–126)
// ==============================================================================
/**
 * Round 2: s = k + c·x. The session is single-use: k is erased in the same transaction that
 * stores s, so a second challenge can never be answered with the same nonce.
 */
export function signSession(p: { sessionId: string; userId: number | null; c: bigint; now?: number }): bigint {
  const now = p.now ?? Date.now();
  const db = getDb();
  const result = db
    .transaction((): { s: bigint } | { expired: true } => {
      const row = loadSession(p.sessionId);
      if (row.user_id !== p.userId) throw new ApiError(403, 'SESSION_NOT_OWNED', 'Sesi milik pengguna lain');
      if (row.status === 'signed') throw new ApiError(409, 'SESSION_CLOSED', 'Sesi sudah selesai');
      if (row.status === 'expired') throw new ApiError(410, 'SESSION_EXPIRED', 'Sesi sudah kedaluwarsa');
      if (row.expires_at < now) {
        db.prepare("UPDATE signing_session SET status = 'expired', k_hex = NULL WHERE id = ?").run(row.id);
        return { expired: true };
      }
      const curve = getCurve(row.curve);
      let s: bigint;
      try {
        s = signerRespond(curve, scalarFromHex(curve, row.k_hex as string), loadSecret(row.key_id), p.c);
      } catch (e) {
        if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_SCALAR', 'Challenge di luar rentang');
        throw e;
      }
      db.prepare("UPDATE signing_session SET status = 'signed', k_hex = NULL, c_hex = ?, s_hex = ?, signed_at = ? WHERE id = ?").run(
        scalarHex(curve, p.c),
        scalarHex(curve, s),
        now,
        row.id,
      );
      db.prepare("UPDATE issuance SET status = 'issued' WHERE session_id = ?").run(row.id);
      return { s };
    })
    .immediate();
  if ('expired' in result) throw new ApiError(410, 'SESSION_EXPIRED', 'Sesi sudah kedaluwarsa');
  return result.s;
}

// ==============================================================================
// [14] Kirim evaluasi anonim: verifikasi token + nullifier anti kirim ganda
//     sumber: src/server/redeem.ts  (baris 40–86)
// ==============================================================================

/**
 * Anonymous redemption. Verification is pure and happens outside the transaction; one BEGIN IMMEDIATE then
 * burns the nullifier and stores the evaluation atomically (a rejected double-spend leaves no trace).
 * Nothing here reads who the caller is, and nothing stored can identify them.
 */
export function redeem(p: { periodId: number; tokenB64: string; items: EvaluationItemInput[]; now?: Date }): {
  evaluationId: string;
  nullifier: string;
  receivedOn: string;
} {
  const key = getKeyForPeriod(p.periodId);
  let raw: Uint8Array;
  try {
    raw = fromBase64Url(p.tokenB64);
  } catch (e) {
    if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_TOKEN_ENCODING', 'Token bukan base64url yang valid');
    throw e;
  }
  // A token of the other curve's size was signed under another period's key: verifiably not ours.
  const otherSize = [TOY, P256].filter((c) => c.id !== key.curve.id).map(tokenBytes);
  if (otherSize.includes(raw.length)) throw new ApiError(403, 'INVALID_SIGNATURE', 'Tanda tangan token tidak valid untuk periode ini');
  let token;
  try {
    token = decodeToken(key.curve, p.tokenB64);
  } catch (e) {
    if (e instanceof CryptoError) throw new ApiError(422, 'INVALID_TOKEN_ENCODING', 'Format token tidak valid');
    throw e;
  }
  if (!verifyToken(key.curve, key.X, token).ok) throw new ApiError(403, 'INVALID_SIGNATURE', 'Tanda tangan token tidak valid untuk periode ini');

  const items = validateItems(p.periodId, p.items);
  const nullifier = nullifierOf(token.m);
  const receivedOn = (p.now ?? new Date()).toISOString().slice(0, 10);
  const evaluationId = toBase64Url(randomBytes(16));
  const db = getDb();
  db.transaction(() => {
    const burned = db.prepare('INSERT OR IGNORE INTO nullifier (period_id, value, spent_on) VALUES (?, ?, ?)').run(p.periodId, nullifier, receivedOn);
    if (burned.changes === 0) throw new ApiError(409, 'TOKEN_SPENT', 'Token sudah dipakai');
    db.prepare('INSERT INTO evaluation (id, period_id, nullifier, token_b64, received_on) VALUES (?, ?, ?, ?, ?)').run(
      evaluationId, p.periodId, nullifier, p.tokenB64, receivedOn,
    );
    const ins = db.prepare('INSERT INTO evaluation_item (evaluation_id, offering_id, q1, q2, q3, q4, q5, comment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const it of items) ins.run(evaluationId, it.offeringId, ...it.scores, it.comment?.trim() || null);
  }).immediate();
  return { evaluationId, nullifier, receivedOn };
}

// ==============================================================================
// [15] Evaluasi dikirim tanpa cookie (credentials: 'omit')
//     sumber: src/lib/api/client.ts  (baris 49–50)
// ==============================================================================
    /** Anonymous by construction: no cookies are sent. */
    submitEvaluation: (body: SubmitEvaluationReq) => call<SubmitEvaluationRes>('POST', '/api/evaluations', body, 'omit'),


// ##############################################################################
// BAGIAN 3 — ORANG 3: KEAMANAN
// ##############################################################################

// ==============================================================================
// [16] Serangan nonce kembar: x = (s1 - s2) / (c1 - c2) mod n
//     sumber: src/lib/attacks/nonceReuse.ts  (baris 9–25)
// ==============================================================================
/**
 * Recovers the signer's secret key x and repeated nonce k from two signatures
 * s1 = k + c1·x (mod n) and s2 = k + c2·x (mod n) produced with the same k.
 */
export function recoverKeyFromNonceReuse(
  curve: Curve,
  c1: bigint,
  s1: bigint,
  c2: bigint,
  s2: bigint,
): NonceReuseRecovery {
  const dc = mod(c1 - c2, curve.n);
  const ds = mod(s1 - s2, curve.n);
  const x = mod(ds * modInv(dc, curve.n), curve.n);
  const k = mod(s1 - c1 * x, curve.n);
  return { x, k };
}

// ==============================================================================
// [17] Bilangan acak aman + rejection sampling (tanpa bias modulo)
//     sumber: src/lib/ecc/random.ts  (baris 5–22)
// ==============================================================================
/** Cryptographically secure random bytes (Web Crypto, works in browser and Node). */
export function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  crypto.getRandomValues(out);
  return out;
}

/**
 * Uniform scalar in [min, n-1] by rejection sampling: draw scalarBytes, mask to
 * bitLength(n) bits, retry when out of range. No modulo bias.
 */
export function randomScalar(c: Curve, min: 0n | 1n = 1n): bigint {
  const mask = (1n << BigInt(bitLength(c.n))) - 1n;
  for (;;) {
    const v = os2ip(randomBytes(c.scalarBytes)) & mask;
    if (v >= min && v < c.n) return v;
  }
}

// ==============================================================================
// [18] Hash ke skalar: expand_message_xmd (RFC 9380) + SHA-256
//     sumber: src/lib/ecc/hash.ts  (baris 37–44)
// ==============================================================================
/** 48 bytes (>= 128 bits more than n needs) make the final `mod n` bias negligible. */
export const HASH_TO_SCALAR_L = 48;

/** hash_to_scalar = os2ip(expand_message_xmd(msg, dst, 48)) mod n. */
export function hashToScalar(c: Curve, dst: string, msg: Uint8Array): bigint {
  const uniform = expandMessageXmd(msg, new TextEncoder().encode(dst), HASH_TO_SCALAR_L);
  return mod(os2ip(uniform), c.n);
}
