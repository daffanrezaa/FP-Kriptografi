import { OracleBlocked, type SigningOracle } from '../attacks/oracle';
import { TOY } from '../ecc/curves';
import { pointFromHex, scalarFromHex, scalarHex } from '../ecc/encoding';
import type {
  ApiErrorBody, ApiErrorCode, EvaluationRowDto, IssuanceRowDto, LabConfigDto, LoginRes, MeRes, NullifierRowDto,
  PeriodsRes, SessionRes, SignRes, SubmitEvaluationReq, SubmitEvaluationRes, SummaryDto,
} from './types';

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

/** `fetch` is injectable so tests can route requests straight to the route handlers. */
export function createApiClient(opts: { fetch?: typeof fetch; baseUrl?: string } = {}) {
  const base = opts.baseUrl ?? '';

  async function call<T>(method: string, path: string, body?: unknown, credentials?: RequestCredentials): Promise<T> {
    const doFetch = opts.fetch ?? fetch;
    const res = await doFetch(base + path, {
      method,
      credentials,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return undefined as T;
    const data = (await res.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
    if (!res.ok) {
      const retry = res.headers.get('retry-after');
      throw new ApiClientError(res.status, data?.error?.code ?? 'INTERNAL', data?.error?.message ?? res.statusText, retry ? Number(retry) : undefined);
    }
    return data as T;
  }

  const api = {
    login: (username: string, password: string) => call<LoginRes>('POST', '/api/auth/login', { username, password }),
    logout: () => call<void>('POST', '/api/auth/logout'),
    me: () => call<MeRes>('GET', '/api/auth/me'),
    periods: () => call<PeriodsRes>('GET', '/api/periods'),
    openTokenSession: (periodId: number) => call<SessionRes>('POST', '/api/token/session', { periodId }),
    signToken: (sessionId: string, c: string) => call<SignRes>('POST', '/api/token/sign', { sessionId, c }),
    /** Anonymous by construction: no cookies are sent. */
    submitEvaluation: (body: SubmitEvaluationReq) => call<SubmitEvaluationRes>('POST', '/api/evaluations', body, 'omit'),
    panitiaSummary: (periodId: number) => call<SummaryDto>('GET', `/api/panitia/summary?periodId=${periodId}`),
    panitiaIssuance: (periodId: number) => call<{ rows: IssuanceRowDto[] }>('GET', `/api/panitia/issuance?periodId=${periodId}`),
    panitiaEvaluations: (periodId: number) => call<{ rows: EvaluationRowDto[] }>('GET', `/api/panitia/evaluations?periodId=${periodId}`),
    panitiaNullifiers: (periodId: number) => call<{ rows: NullifierRowDto[] }>('GET', `/api/panitia/nullifiers?periodId=${periodId}`),
    labConfig: () => call<LabConfigDto>('GET', '/api/lab/config'),
    setLabSerialize: (serialize: boolean) => call<LabConfigDto>('PUT', '/api/lab/config', { serialize }),
    openLabSession: () => call<SessionRes>('POST', '/api/lab/session', {}),
    signLab: (sessionId: string, c: string) => call<SignRes>('POST', '/api/lab/sign', { sessionId, c }),
    resetLab: () => call<void>('POST', '/api/lab/reset'),
    /** The Attack Lab's view of the real LAB endpoints; 409 SESSION_BUSY means the signer serializes. */
    labOracle(): SigningOracle {
      return {
        async open() {
          try {
            const s = await api.openLabSession();
            return { sessionId: s.sessionId, R: pointFromHex(TOY, s.R) };
          } catch (e) {
            if (e instanceof ApiClientError && e.code === 'SESSION_BUSY') throw new OracleBlocked();
            throw e;
          }
        },
        async respond(sessionId, c) {
          return scalarFromHex(TOY, (await api.signLab(sessionId, scalarHex(TOY, c))).s);
        },
      };
    },
  };
  return api;
}

export const apiClient = createApiClient();
export const labOracle = (): SigningOracle => apiClient.labOracle();
