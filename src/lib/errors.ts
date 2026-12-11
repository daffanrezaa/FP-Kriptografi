export type CryptoErrorCode =
  | 'BAD_HEX'
  | 'BAD_BASE64'
  | 'BAD_LENGTH'
  | 'BAD_PREFIX'
  | 'NOT_ON_CURVE'
  | 'INFINITY'
  | 'NON_CANONICAL'
  | 'SCALAR_RANGE'
  | 'NOT_INVERTIBLE'
  | 'UNBLIND_CHECK_FAILED';

/** Error carrying a stable machine-readable `code` (mapped to HTTP 422 by the server). */
export class CryptoError extends Error {
  constructor(
    readonly code: CryptoErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'CryptoError';
  }
}
