import type { AffinePoint, Curve, CurveId } from '../lib/ecc/curve';
import { getCurve } from '../lib/ecc/curves';
import { pointFromHex, pointHex, scalarFromHex, scalarHex } from '../lib/ecc/encoding';
import { generateKeyPair } from '../lib/blind/signer';
import { getDb } from './db';
import { ApiError } from './http';

export interface KeyRecord {
  id: number;
  periodId: number;
  periodCode: string;
  periodKind: 'real' | 'lab';
  curve: Curve;
  X: AffinePoint;
  serialize: boolean;
}

interface KeyRow {
  id: number;
  period_id: number;
  code: string;
  kind: 'real' | 'lab';
  curve: CurveId;
  public_hex: string;
  serialize: number;
}

const SELECT = `SELECT k.id, k.period_id, p.code, p.kind, k.curve, k.public_hex, k.serialize
  FROM signing_key k JOIN period p ON p.id = k.period_id`;

function toRecord(r: KeyRow): KeyRecord {
  const curve = getCurve(r.curve);
  return {
    id: r.id,
    periodId: r.period_id,
    periodCode: r.code,
    periodKind: r.kind,
    curve,
    X: pointFromHex(curve, r.public_hex),
    serialize: r.serialize === 1,
  };
}

/** Real-period keys always serialize (ROS mitigation), whatever the DB row says. Only LAB may toggle. */
export const isSerialized = (key: KeyRecord): boolean => key.periodKind === 'real' || key.serialize;

export function getKeyForPeriod(periodId: number): KeyRecord {
  const row = getDb().prepare(`${SELECT} WHERE k.period_id = ?`).get(periodId) as KeyRow | undefined;
  if (!row) throw new ApiError(404, 'PERIOD_NOT_FOUND', 'Periode tidak ditemukan');
  return toRecord(row);
}

export function getLabKey(): KeyRecord {
  const row = getDb().prepare(`${SELECT} WHERE p.kind = 'lab'`).get() as KeyRow | undefined;
  if (!row) throw new ApiError(404, 'PERIOD_NOT_FOUND', 'Periode lab tidak ditemukan');
  return toRecord(row);
}

/** The signing secret x. Never log or return it. */
export function loadSecret(keyId: number): bigint {
  const row = getDb().prepare('SELECT curve, secret_hex FROM signing_key WHERE id = ?').get(keyId) as
    | { curve: CurveId; secret_hex: string }
    | undefined;
  if (!row) throw new ApiError(404, 'PERIOD_NOT_FOUND', 'Kunci tidak ditemukan');
  return scalarFromHex(getCurve(row.curve), row.secret_hex);
}

export function createKey(periodId: number, curveId: CurveId): KeyRecord {
  const curve = getCurve(curveId);
  const kp = generateKeyPair(curve);
  getDb()
    .prepare('INSERT INTO signing_key (period_id, curve, public_hex, secret_hex, serialize, created_at) VALUES (?, ?, ?, ?, 1, ?)')
    .run(periodId, curveId, pointHex(curve, kp.X), scalarHex(curve, kp.x), Date.now());
  return getKeyForPeriod(periodId);
}
