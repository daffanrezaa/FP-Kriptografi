import type { AffinePoint } from '../ecc/curve';

/** A signer the attacker can talk to: in-memory (tests) or the real /api/lab endpoints (api/client.ts). */
export interface SigningOracle {
  open(): Promise<{ sessionId: string; R: AffinePoint }>; // throws OracleBlocked on 409 SESSION_BUSY
  respond(sessionId: string, c: bigint): Promise<bigint>;
}

export class OracleBlocked extends Error {
  constructor(message = 'signer refused a concurrent session') {
    super(message);
    this.name = 'OracleBlocked';
  }
}
